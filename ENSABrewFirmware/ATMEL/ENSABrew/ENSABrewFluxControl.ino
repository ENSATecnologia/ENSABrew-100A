//*******************************************************************************************
// Arquivo C/C++ do Projeto Controlador de Patamares -- ENSABrewControll
//-------------------------------------------------------------------------------------------
//
// Arquivo: ENSABrewFluxControl.ino
//
// Autor  : Cláudio B. Pimenta, A.S
// Autor  : Jânio Anselmo, Eng. Me.
// Autor  : Thiago Anselmo, Tecgº
// Autor  : Gabriel da Silva Caetano
//
// CPU    : ATMega2561 - MegaCore
// Clock  : 16MHz
//
//*******************************************************************************************

//WWWWWWWWWW*********************************************************************************
// Função: adicionarAgua
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void adicionarAgua(void ) 
{
  // Sinaliza contagem do fluxo habilitada
  _stopCountFlux = false;

  if (_keyPress && (_KEY_LEFT || _KEY_ESC)) 
  {
    // Reseta a entrada de dados
    resetDataInput(false);

    // Se é calibração
    if(_auxAdjustCalFactor) 
    {
      // Limpa a flag de sinalização de calibração
      _auxAdjustCalFactor = false;
      // Cálcula o fator automaticamente
      passoMaquina = mMENU_CAL_FACTOR;
      // Retorna
      return;
    }
    else { passoMaquina = mMENU; return; }
  }

  // Se for calibração
  if(_auxAdjustCalFactor)
    entradaValorGeral(5, 1, 10, true);
  else 
    entradaValorGeral(30, 1, configGeral.limiteLitros, true);
  if (_endValue) 
  {
    _endValue = false;
    volumeDigitado = valorDigitado;
    
    wdtResetFluxo = 0;
    _flagResetFluxo = false;
    
    // Cada enchimento conta a partir do zero
    zeraFluxo();
    
    iniciaVerificaFluxo();
    passoMaquina = mCALCULA_FLUXO;
    abreAgua();
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: abreAgua - Liga o relé da bomba que enche a panela de cima, se ela não estiver cheia
// Data  : 24/12/2026
//WWWWWWWWWW*********************************************************************************

void abreAgua(void ) 
{
  if (panelaCheia())
    fechaAguaPorFalha(FLUXO_CHEIO);
  else
    digitalWrite(PINO_RELAY1, HIGH);
}

//WWWWWWWWWW*********************************************************************************
// Função: iniciaVerificaFluxo
// Data  : 24/12/2026
//WWWWWWWWWW*********************************************************************************

void iniciaVerificaFluxo(void ) 
{
  falhaFluxo = FLUXO_OK;
  tempoInicioFluxo = millis();
  tempoUltimoPulso = tempoInicioFluxo;
}

//WWWWWWWWWW*********************************************************************************
// Função: verificaFalhaFluxo - Fecha a água sem fluxo ou por tempo máximo
// Data  : 24/12/2026
//WWWWWWWWWW*********************************************************************************

boolean verificaFalhaFluxo(void ) 
{
  uint8_t auxSREG = SREG; cli();
  uint16_t auxPulsos = Npulse;
  SREG = auxSREG;

  if (auxPulsos != 0)
    tempoUltimoPulso = millis();

  // Só verifica com a água aberta
  if (!digitalRead(PINO_RELAY1))
    return(false);

  // Tempo máximo: volume pedido na vazão mínima esperada
  unsigned long tempoMaxFluxo = (volumeDigitado * 60000UL) / VAZAO_MINIMA;

  if (panelaCheia())
    fechaAguaPorFalha(FLUXO_CHEIO);
  else if (millis() - tempoUltimoPulso >= TEMPO_SEM_FLUXO)
    fechaAguaPorFalha(FLUXO_PARADO);
  else if (millis() - tempoInicioFluxo >= tempoMaxFluxo)
    fechaAguaPorFalha(FLUXO_TEMPO);
  else
    return(false);
  return(true);
}

//WWWWWWWWWW*********************************************************************************
// Função: fechaAguaPorFalha - Fecha a água e pausa a contagem - ENTER retoma, ESC sai
// Data  : 24/12/2026
//WWWWWWWWWW*********************************************************************************

void fechaAguaPorFalha(uint8_t auxFalha) 
{
  falhaFluxo = auxFalha;
  digitalWrite(PINO_RELAY1, LOW);
  _stopCountFlux = true;

  // Na calibração ENTER confirmaria o volume, então abandona sem alterar o fator
  if (_auxAdjustCalFactor) 
  {
    _auxAdjustCalFactor = false;
    bipAtencao();
    if (falhaFluxo == FLUXO_PARADO)
      printDisplay(F("   SEM FLUXO!   "), F("  Agua FECHADA  "), TEMPO_ALARME);
    else if (falhaFluxo == FLUXO_CHEIO)
      printDisplay(F(" Panela CHEIA!  "), F("  Agua FECHADA  "), TEMPO_ALARME);
    else
      printDisplay(F("Tempo ESGOTADO! "), F("  Agua FECHADA  "), TEMPO_ALARME);
    passoMaquina = mMENU_CAL_FACTOR;
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: callPulse - Interruption INT SENSOR FLOW
// Data  : 09/09/2016 09:55
// Revisão  :
//WWWWWWWWWW*********************************************************************************

void callPulse(void ) 
{
  Npulse++;
}

//WWWWWWWWWW*********************************************************************************
// Função: zeraFluxo - Zera o fluxo, o volume e os pulsos de uma vez
// Data  : 25/12/2026
//WWWWWWWWWW*********************************************************************************

void zeraFluxo(void ) 
{
  uint8_t auxSREG = SREG;
  cli();
  flow = 0; liters = 0;
  milli = 0; Npulse = 0;
  SREG = auxSREG;
}

//WWWWWWWWWW*********************************************************************************
// Função: calculaFluxo - Calcula o fluxo e volume de entrada
// Data  : 09/09/2016 09:55
// Revisão  :
//WWWWWWWWWW*********************************************************************************

void calculaFluxo(float alarmNivel) 
{
  // Proteção contra sensor de fluxo parado ou enchimento longo demais
  if (verificaFalhaFluxo())
    return;
  if (falhaFluxo != FLUXO_OK && _flag3000ms)
    bipAlarme();

  if (_keyPress) 
  {
    if (_KEY_ESC) 
    {
      // Carrega os 5 segundos para zerar o fluxo
      if(wdtResetFluxo == 0 && !_flagResetFluxo) 
      {
        wdtResetFluxo = 5;
        _flagResetFluxo = true;
      }
    }
    else if (_KEY_SELECT) 
    {
      if(_auxAdjustCalFactor) 
      {
        // Desatraca o relé
        digitalWrite(PINO_RELAY1, LOW);
        // Limpa a flag de sinalização de calibração
        _auxAdjustCalFactor = false;
        // Cálcula o fator automaticamente
        passoMaquina = mAUTO_CAL_FACTOR;
          return;
      }
      // Se não for calibração, simplesmente para a contagem
      else {
        { uint8_t auxSREG = SREG; cli(); Npulse = 0; SREG = auxSREG; }
        _stopCountFlux = !_stopCountFlux;
        // Ao retomar, recomeça os tempos da proteção
        if (_stopCountFlux)
          digitalWrite(PINO_RELAY1, LOW);
        else
        {
          iniciaVerificaFluxo();
          abreAgua();
        }
      }
    }
  }
  else if(_flagResetFluxo) 
  {
    int auxReadADC = analogRead(PINO_TECLADO);
    
    /*
      Verifica se o botão ESC não está pressionado, se já soltou,
      volta para o menu, se não, continua contando para zerar
    */

    if(auxReadADC > 50) 
    {
      wdtResetFluxo = 0;
      _flagResetFluxo = false;
      digitalWrite(PINO_RELAY1, LOW);
      
      // Se é calibração
      if(_auxAdjustCalFactor) 
      {
        // Limpa a flag de sinalização de calibração
        _auxAdjustCalFactor = false;
        // Cálcula o fator automaticamente
        passoMaquina = mMENU_CAL_FACTOR;
      }
      else passoMaquina = mMENU;
      return;
    }
  }

  else if (_flag1000ms && !_stopCountFlux) 
  {
    _flag1000ms = false;
    detachInterrupt(digitalPinToInterrupt(PINO_FLUXO));
    // Retira os pulsos de uma vez; a conta demora e fica fora da seção protegida
    uint8_t auxSREG = SREG; cli();
    uint16_t auxPulsos = Npulse; Npulse = 0;
    SREG = auxSREG;

    float auxFlow = (auxPulsos / configGeral.calFactor);
    float auxMilli = (auxFlow / 60);

    // Soma sem ser cortada: a interrupção do timer também zera estes valores
    auxSREG = SREG; cli();
    flow = auxFlow; milli = auxMilli;
    liters = liters + auxMilli;
    float auxLiters = liters;
    SREG = auxSREG;
    attachInterrupt(digitalPinToInterrupt(PINO_FLUXO), callPulse, RISING);
    if ((auxLiters > 0) && (alarmNivel > 0)) 
    {
      if (auxLiters >= alarmNivel) 
      {
        digitalWrite(PINO_RELAY1, LOW);

        // Se era calibração
        if(_auxAdjustCalFactor) 
        { 
          printDisplay(F(" Volume Inserido"), F("  Foi Atingido! "), TEMPO_CONF);
          // Limpa a flag de sinalização de calibração
          _auxAdjustCalFactor = false;
          // Cálcula o fator automaticamente
          passoMaquina = mAUTO_CAL_FACTOR;
          // Retorna
          return;
        }
        else if (_keyPress) 
        {
          if (_KEY_ESC) 
          { passoMaquina = mMENU; return; }
        }
        if (_flag3000ms)
          bipAlarme();
      }
    }

    // Envia os dados do fluxo
    if(_connectedAPP)
      sendDataFlux();
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: sendDataFlux
// Data  : 10/09/2019 15:30
//WWWWWWWWWW*********************************************************************************

void sendDataFlux(void ) 
{
  // Informações sobre o dado (tipo do cabeçalho, tipo do dado e tamanho do dado)
  uint8_t auxInfoData[3] = {_HEADER_EVENT, _COUNT_FLUX, 1};
  // Dado em si, com o número do comando
  String auxSendData[3];

  // Número do comando
  auxSendData[0] = F("03");
  auxSendData[1] = String(leValor(flow));
  auxSendData[2] = String(leValor(liters));
  
  // Envia o dado ao APP
  sendDataAPP(&auxInfoData[0], &auxSendData[0]);
}

//WWWWWWWWWW*********************************************************************************
// Função: adjustCalFactor
// Data  : 19/09/2019 14:46
//WWWWWWWWWW*********************************************************************************

boolean adjustCalFactor(float auxAdjustCalFactor, boolean auxTypeAdjust, boolean auxCommand) 
{
  float auxNovoFator = auxAdjustCalFactor;

  // Se for ajuste automático, faz o cálculo, sendo auxAdjustCalFactor os litros inseridos (reais)
  // O fator divide os pulsos: se contou menos litros do que o real, ele precisa diminuir
  if(auxTypeAdjust == _AUTO_ADJUSTMENT)
    auxNovoFator = ((leValor(liters) * configGeral.calFactor) / auxAdjustCalFactor);
  // Se for ajuste manual, fixa no valor máximo
  else if(auxNovoFator > MAX_CAL_FACTOR)
    auxNovoFator = MAX_CAL_FACTOR;

  // Fora da faixa (ou sem litros contados) mantém o fator atual
  if(!(auxNovoFator >= MIN_CAL_FACTOR && auxNovoFator <= MAX_CAL_FACTOR))
    return(false);

  configGeral.calFactor = auxNovoFator;
  
  // Salva a configuração
  salvaConfigGeral(auxCommand);
  return(true);
}

//WWWWWWWWWW*********************************************************************************
// Função: manualCalFactor
// Data  : 13/12/2019 14:00
//WWWWWWWWWW*********************************************************************************

void manualCalFactor(void )
{
  if (_keyPress && (_KEY_LEFT || _KEY_ESC)) 
  {
    // Reseta a entrada de dados
    resetDataInput(false);
    // Volta ao menu
    passoMaquina = mMENU_CAL_FACTOR;
    // Retorna
    return;
  } 
  
  // Configura o dado em questão
  entradaValorGeral(configGeral.calFactor, 1, MAX_CAL_FACTOR, true);
  // Se finalizou a configuração
  if (_endValue) 
  {
    // Reseta a entrada de dados
    resetDataInput(false);
    // Configura o valor
    adjustCalFactor(valorDigitado, _MANUAL_ADJUSTMENT, _CONFIG_MENU);
    // Retorna ao menu
    passoMaquina = mMENU_CAL_FACTOR;
    // Retorna
    return;
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: autoCalFactor
// Data  : 13/12/2019 14:05
//WWWWWWWWWW*********************************************************************************

void autoCalFactor(void )
{
  // Configura o novo fator
  if (!adjustCalFactor(volumeDigitado, _AUTO_ADJUSTMENT, _CONFIG_MENU)) 
  {
    bipAtencao();
    printDisplay(F("Ajuste RECUSADO "), F(" Fator Mantido  "), TEMPO_ALARME);
  }
  // Apresenta na tela o novo fator
  else
    printDisplay(F(" Valor do Fator "), String("Ajustado: " + String(configGeral.calFactor, 1)), TEMPO_CONF+1);
  
  // Retorna ao menu
  passoMaquina = mMENU_CAL_FACTOR;

  // Reseta o fluxo
  volumeDigitado = 0;
  zeraFluxo();
}

