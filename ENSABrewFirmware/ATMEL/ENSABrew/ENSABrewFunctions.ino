//*******************************************************************************************
// Arquivo C/C++ do Projeto Controlador de Patamares -- ENSABrewControll
//-------------------------------------------------------------------------------------------
//
// Arquivo: ENSABrewFunctions.ino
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
// Funcão: controlTemperatureTasks
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void controlTemperatureTasks(void ) 
{
  // ----------------------------------------------------------------
  // Rotina de leitura 

  if (_readTemperature) 
  {
    _readTemperature = false;
    float leitura = thermistor.getTemp();

    // Leitura plausível (NaN não passa em nenhuma das comparações)
    if (leitura >= TEMP_MIN_SENSOR && leitura <= TEMP_MAX_SENSOR)
    {
      // Na primeira leitura, se mudou a quantidade de amostras ou se o sensor voltou 
      // de uma falha, recomeça a média com a leitura atual
      if (contaFalhaSensor >= LEITURAS_FALHA_SENSOR || amostrasFiltro != configGeral.sampleTemperature) 
      {
        amostrasFiltro = configGeral.sampleTemperature;
        for (register uint16_t i = 0; i < configGeral.sampleTemperature; i++)
          filtroTemperatura[i] = leitura;
      }
      contaFalhaSensor = 0;

      // Desloca de trás para a frente, para não copiar a mesma amostra em todas as posições
      for (register uint16_t i = configGeral.sampleTemperature - 1; i > 0; i--)
        filtroTemperatura[i] = filtroTemperatura[i - 1];
      filtroTemperatura[0] = leitura;
      mediaTemperature = 0;
      for (register uint16_t j = 0; j < configGeral.sampleTemperature; j++)
        mediaTemperature += filtroTemperatura[j];  //somatório das amostras
      mediaTemperature /= configGeral.sampleTemperature; //média dos valores
    }
    // Leitura inválida não entra na média; se persistir, a temperatura fica "sem sensor" (NaN)
    else if (contaFalhaSensor < LEITURAS_FALHA_SENSOR)
    {
      contaFalhaSensor++;
      if (contaFalhaSensor >= LEITURAS_FALHA_SENSOR)
        mediaTemperature = NAN;
    }
  }
  
  // ----------------------------------------------------------------
  // Rotina de controle - PID

  controlPIDTasks();

  // ----------------------------------------------------------------
  // Rotina de envio

  // Se o envio da temperatura estiver habilitado e se já está liberado, envia
  if (configGeral.timeSendTemp != 0 && wdtSendTemp == 0) 
  {
    // Recarrega o temporizador
    switch (passoMaquina) 
    {

      /*
        Se estiver em brassagem (em processo de alcance de  
        temperatura), carrega o tempo para envio em brassagem
      */
      case mLOOP_BRASSAGEM:
      case mLOOP_FERVURA:
        
        wdtSendTemp = configGeral.tempoEnvioBrassagem;
      
      break;

      /*
        Se estiver em brassagem (com temperatura já alcançada), não 
        envia a temperatura, pois já será enviada em outro objeto
      */
      case mMENU_FERVURA:
      case mADICAO_FERVURA:
      case mEXECUTA_FERVURA:
      case mMENU_DESCANSO:
      case mLOOP_DESCANSO:
      case mEXECUTA_DESCANSO:
      case mLOOP_WHIRLPOOL:
      case mMENU_WHIRLPOOL:
      case mEXECUTA_WHIRLPOOL:
        
        return;

      break;

      // Se não, recarrega o temporizador
      default: wdtSendTemp = configGeral.timeSendTemp; break;
    }

    // Se já atingiu a temperatura, também não envia a mesma
    if(_contaTempo) return;

    // Se está conectado ao APP
    if(_connectedAPP)
    {
      // mediaTemperature = 25;
      // Informações sobre o dado (tipo do cabeçalho, tipo do dado e tamanho do dado)
      uint8_t auxInfoData[3] = {_HEADER_EVENT, _TEMPERATURE, 1};
      // Dado em si, com o número do comando
      String auxSendData[2] = {F("02"), String((float)(mediaTemperature), 2)};
      // Envia o dado ao APP
      sendDataAPP(&auxInfoData[0], &auxSendData[0]);
    }
  }

  // ----------------------------------------------------------------
}


//WWWWWWWWWW*********************************************************************************
// Função: leTempo - Lê um contador da interrupção sem que ele mude no meio da leitura
// Data  : 24/12/2026
//WWWWWWWWWW*********************************************************************************

int leTempo(volatile int &auxContador) 
{
  uint8_t auxSREG = SREG;
  cli();
  int auxTempo = auxContador;
  SREG = auxSREG;
  return(auxTempo);
}

unsigned int leTempo(volatile unsigned int &auxContador) 
{
  uint8_t auxSREG = SREG;
  cli();
  unsigned int auxTempo = auxContador;
  SREG = auxSREG;
  return(auxTempo);
}

//WWWWWWWWWW*********************************************************************************
// Função: leValor - Lê um valor com vírgula sem que a interrupção o mude no meio da leitura
// Data  : 25/12/2026
//WWWWWWWWWW*********************************************************************************

float leValor(volatile float &auxOrigem) 
{
  uint8_t auxSREG = SREG;
  cli();
  float auxValor = auxOrigem;
  SREG = auxSREG;
  return(auxValor);
}

//WWWWWWWWWW*********************************************************************************
// Função: zeraTempos - Zera os tempos da etapa sem ser cortada pela interrupção que os conta
// Data  : 25/12/2026
//WWWWWWWWWW*********************************************************************************

void zeraTempos(void ) 
{
  uint8_t auxSREG = SREG;
  cli();
  tempoInicial = 0;
  tempoProximo = 0;
  SREG = auxSREG;
}

//WWWWWWWWWW*********************************************************************************
// Função: zeraTempoInicial - Zera só o tempo decorrido sem ser cortada pela interrupção
// Data  : 25/12/2026
//WWWWWWWWWW*********************************************************************************

void zeraTempoInicial(void ) 
{
  uint8_t auxSREG = SREG;
  cli();
  tempoInicial = 0;
  SREG = auxSREG;
}

//WWWWWWWWWW*********************************************************************************
// Função: zeraTempoProximo - Zera só o próximo tempo sem ser cortada pela interrupção
// Data  : 25/12/2026
//WWWWWWWWWW*********************************************************************************

void zeraTempoProximo(void ) 
{
  uint8_t auxSREG = SREG;
  cli();
  tempoProximo = 0;
  SREG = auxSREG;
}

//WWWWWWWWWW*********************************************************************************
// Função: somaTempoProximo - Avança ou atrasa o próximo tempo sem perder a contagem da interrupção
// Data  : 25/12/2026
//WWWWWWWWWW*********************************************************************************

void somaTempoProximo(int auxSegundos) 
{
  uint8_t auxSREG = SREG;
  cli();
  tempoProximo = tempoProximo + auxSegundos;
  SREG = auxSREG;
}

//WWWWWWWWWW*********************************************************************************
// Função: carregaTempoTela - Carrega o tempo da mensagem sem ser cortada pela interrupção
// Data  : 25/12/2026
//WWWWWWWWWW*********************************************************************************

void carregaTempoTela(int auxTempoTela) 
{
  uint8_t auxSREG = SREG;
  cli();
  wdtTimesDisplay = auxTempoTela;
  SREG = auxSREG;
}

//WWWWWWWWWW*********************************************************************************
// Função: contandoTempo
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

boolean contandoTempo(void ) 
{
  if (leTempo(tempoInicial) == 0) return false;
  else return true;
}

//WWWWWWWWWW*********************************************************************************
// Função: respondeBrassagemRemota
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void respondeBrassagemRemota(void ) 
{
  // "typeCmd = FF"
}

//WWWWWWWWWW*********************************************************************************
// Função: calculaSpeed
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void calculaSpeed(int prTemperatura) 
{
  if (tempInicialAquecimento > - 1000 )
    speedAquecimento = (prTemperatura - tempInicialAquecimento);
  else
    speedAquecimento = 0;
}

//WWWWWWWWWW*********************************************************************************
// Função: calculaGrauPorMinuto
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void calculaGrauPorMinuto(float prTemperaturaFloat) 
{
  int tempo = 0;
  if (tempoInicialVelocidade == 0) 
  {
    temperaturaFloatInicial = prTemperaturaFloat;
    tempo++;
  }
  if (tempo >= 60) 
  { //Segundos
    grauPorMinuto = temperaturaFloatInicial - prTemperaturaFloat;
    if (grauPorMinuto < 0)
      grauPorMinuto = 0;
    tempoInicialVelocidade = 0;
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: enviaTela
// Data  : 13/02/19 11:30
//WWWWWWWWWW*********************************************************************************

String enviaTela(boolean auxSendData) 
{
  String telaAtual = F("Void");

  switch(passoMaquina) 
  {
    case mSTANDBY:
      telaAtual = F("Stand-By");
      opcaoAtual = F("Void");
      break;
      
    case mMENU:
      telaAtual = F("Menu Principal");
      break;

    case mRECEITASEL:
      telaAtual = String(F("Menu da Receita: ")) + String(receitaSel.nome);
      break;
    
    case mMENU_CONFIGURACAO:
      telaAtual = F("Menu Configuracao");
      break;

    case mMENU_USER_CONFIG:
      telaAtual = F("Menu Configuracao Usuario");
      break;
    
    case mSENHA_CONFIGURACAO: 
      telaAtual = F("Digitar a Senha");
      break;

    case mSET_DATA_HORA:
      telaAtual = F("Configurar Data e Hora");
      break;

    // ------------------------------------------------------------------------

    case mVISUALIZA_RECEITA:

      switch(auxVisualizaReceita)
      {
        case mNOME_RECEITA:
          telaAtual = String(F("Nome: ")) + String(prReceita.nome);
        break;

        case mQT_PATAMAR:
          telaAtual = String(F("Quantidade de PATAMARES: ")) + String(prReceita.qtdePatamar);
        break;

        case mTEMPMAX_PATAMAR:
          telaAtual = String(F("Temperatura do PATAMAR ")) + 
                      String(ind + 1) + String(F(": ")) + 
                      String(prReceita.patamar[ind].temperaturaMax) + String(F("C"));
        break;

        case mMINUTO_PATAMAR:
          telaAtual = String(F("Tempo PATAMAR ")) + String(ind + 1) + String(F(": ")) +
                      String(prReceita.patamar[ind].tempo) + String(F(" minutos"));
        break;

        case mTEMPMAX_FERVURA:
          telaAtual = String(F("Temperatura da FERVURA: ")) + 
                String(prReceita.tempFervura) + String(F("C"));
        break;

        case mMAXMIN_FERVURA:
          telaAtual = String(F("Tempo da FERVURA: ")) + String(prReceita.qtdeMinFervura) + String(F(" minutos"));
        break;

        case mQT_ADICAO:
          telaAtual = String(F("Quantidade de ADICOES: ")) + String(prReceita.qtdeAdicao);
        break;

        case mNOME_ADICAO:
          telaAtual = String(F("Nome da ADICAO ")) + String(ind + 1) + 
                      String(F(": ")) + String(prReceita.adicao[ind].nome);
        break;

        case mGRAMAS_ADICAO:
          telaAtual = String(F("Quantidade da ADICAO ")) + String(ind + 1) + String(F(": ")) +
                String(prReceita.adicao[ind].qtde) + String(F(" gramas"));
        break;

        case mMINUTOS_ADICAO:
          telaAtual = String(F("Tempo ADICAO: ")) + String(ind + 1) + String(F(": ")) +
                    String(prReceita.adicao[ind].tempo) + String(F(" minutos"));
        break;

            case mQT_WHIRLPOOL:
          telaAtual = String(F("Quantidade de WHIRLPOOL: ")) + String(prReceita.qtdeWhirlpool);
        break;

            case mMINUTO_WHIRLPOOL:
          telaAtual = String(F("Tempo do WHIRLPOOL   ")) + actualWhirlpool(ind) + String(F(": ")) +
                  String(prReceita.whirlpool[ind].tempo) + String(F(" minutos"));
        break;

            case mQT_DESCANSO:
          telaAtual = String(F("Quantidade de DESCANSO  ")) + String(prReceita.qtdeDescanso);
        break;

            case mMINUTO_DESCANSO:
            telaAtual = String(F(" Tempo DESCANSO: ")) +
                        String(prReceita.descanso[ind].tempo) + String(F(" minutos"));
        break;
      }

      break;

    // ------------------------------------------------------------------------
    
    case mRECEITAS:
      telaAtual = F("Menu Receitas");
      break;

     case mNOME_RECEITA:
      telaAtual = F("Nome da Receita");
      opcaoAtual = F("Void");
      break;

    case mQT_PATAMAR:
      telaAtual = F("Quantidade de Patamares");
      opcaoAtual = F("Void");
      break;

    case mTEMPMAX_PATAMAR:
      if(qtdePatamar < ind+1)
        telaAtual = F("Void");
      else
        telaAtual = "Temperatura MAX Patamar " + String(ind + 1);
        opcaoAtual = F("Void");
      break;

    case mMINUTO_PATAMAR:
      if(qtdePatamar < ind+1)
        telaAtual = F("Void");
      else
        telaAtual = "Tempo do Patamar " + String(ind + 1);
        opcaoAtual = F("Void");
      break;

    case mTEMPMAX_FERVURA:
      telaAtual = F("Temperatura de Fervura");
      opcaoAtual = F("Void");
      break;

    case mMAXMIN_FERVURA:
      telaAtual = F("Tempo de Fervura");
      opcaoAtual = F("Void");
      break;

    case mQT_ADICAO:
      telaAtual = F("Quantidade de Adicao");
      opcaoAtual = F("Void");
      break;

    case mNOME_ADICAO:
      if(qtdeAdicao < ind+1)
        telaAtual = F("Void");
      else
        telaAtual = "Nome da Adicao " + String(ind + 1);
        opcaoAtual = F("Void");
      break;

    case mGRAMAS_ADICAO:
      if(qtdeAdicao < ind+1)
        telaAtual = F("Void");
      else
        telaAtual = "Gramas da Adicao " + String(ind + 1);
        opcaoAtual = F("Void");
      break;

    case mMINUTOS_ADICAO:
      if(qtdeAdicao < ind+1)
        telaAtual = F("Void");
      else
        telaAtual = "Tempo da Adicao " + String(ind + 1);
        opcaoAtual = F("Void");
      break;

    case mQT_WHIRLPOOL:
      telaAtual = F("Quantidade de Whirpool");
      opcaoAtual = F("Void");
      break;

    case mMINUTO_WHIRLPOOL:
      if(qtdeWhirlpool < ind+1)
        telaAtual = F("Void");
      else
        telaAtual = "Tempo do Whirpool " + String(ind + 1);
        opcaoAtual = F("Void");
      break;

    case mQT_DESCANSO:
      telaAtual = F("Quantidade de descanso");
      opcaoAtual = F("Void");
      break;

    case mMINUTO_DESCANSO:
      telaAtual = F("Tempo de Descanso");
      opcaoAtual = F("Void");
      break;

    case mSALVA_RECEITA:
      if (prOper == _CRIAR_RECEITA)
        telaAtual = F("Fim da Criacao da Receita");
      else if(prOper == _EDITAR_RECEITA)
        telaAtual = F("Fim da Edicao da Receita");
      break;

    case mADICIONAR_AGUA:
      telaAtual = F("Adicionar Agua");
      break;

    case mDERRUBAR_MALTE:
      telaAtual = F("Derrubar Malte?");
      resetEnviosTela();
      break;

    case mMENU_FERVURA:
      telaAtual = F("Iniciar Fervura?");
      resetEnviosTela();
      break;

    case mMENU_WHIRLPOOL:
      telaAtual = F("Iniciar Whirpool?");
      resetEnviosTela();
      break;

    case mADICAO_FERVURA:
      telaAtual = F("Colocar Adicao?");
      opcaoAtual = (String((float)(adicaoFervura[numAdicao].qtde), 2) +
                   "g - " + adicaoFervura[numAdicao].nome);
      break;

    case mLIMPA_EEPROM:
      if(!auxResp)
        telaAtual = F("Reset Defaults?");
      else 
        telaAtual = F("Apagar receitas?");
      if(opcaoAtual != ST_RESP_SIM && opcaoAtual != ST_RESP_NAO)
        opcaoAtual = F("Void");
    break;

    case mSET_MAX_PATAMAR:
      telaAtual = F("Maximo de Patamares");
      opcaoAtual = F("Void");
      break;

    case mSET_LIMITE_LITROS:
      telaAtual = F("Limite de Litros do Enchimento");
      opcaoAtual = F("Void");
      break;

    case mSET_GRAU_MINUTO:
      telaAtual = F("Grau por Minuto");
      opcaoAtual = F("Void");
      break;

    case mSET_PWM_SETPOINT:
      telaAtual = F("PWM p/ Setpoint");
      opcaoAtual = F("Void");
      break;

    case mSET_AQUECE_VAZIA:
      telaAtual = F("Aquecer com a panela de baixo vazia?");
      if(opcaoAtual != ST_RESP_SIM && opcaoAtual != ST_RESP_NAO)
        opcaoAtual = F("Void");
      break;

    case mSET_SAMPLE_TEMP:
      telaAtual = F("Media de Temperatura");
      opcaoAtual = F("Void");
      break;

    case mMENU_CAL_FACTOR:
      telaAtual = F("Menu de Ajuste de Volume");
      break;
    
    case mAUTO_CAL_FACTOR:
      telaAtual = F("Ajuste Automatico de Volume");
      opcaoAtual = F("Void");
      break;
    
    case mMANUAL_CAL_FACTOR:
      telaAtual = F("Ajuste Manual de Volume");
      opcaoAtual = F("Void");
      break;

    case mMENU_TEMPO_ENVIO:
      telaAtual = F("Menu de Configuracao dos Tempos de Envio");
      break;
    
    case mSET_SEND_TIME_AC:
      telaAtual = F("Envio da Leitura AC");
      opcaoAtual = F("Void");
      break;

    case mSET_SEND_TIME_TEMP:
      telaAtual = F("Envio da Temperatura");
      opcaoAtual = F("Void");
      break;
    
    case mMENU_CONFIG_PID:
      telaAtual = F("Menu de Configuracao do PID");
      break;

    case mCONFIG_KP_PID:
      telaAtual = F("Configurar PID: KP");
      opcaoAtual = F("Void");
      break;

    case mCONFIG_KI_PID:
      telaAtual = F("Configurar PID: KI");
      opcaoAtual = F("Void");
      break;

    case mCONFIG_KD_PID:
      telaAtual = F("Configurar PID: KD");
      opcaoAtual = F("Void");
      break;

    default: break;
  }

  // Se está liberado para envio
  if(telaAtual != F("Void") && auxSendData) 
  {
    // Informações sobre o dado (tipo do cabeçalho, tipo do dado e tamanho do dado)
    uint8_t auxInfoData[3] = {_HEADER_SCREEN, NULL, 1};
    // Envia o dado ao APP
    sendDataAPP(&auxInfoData[0], &telaAtual);
  }

  // Retorna a tela atual
  return(telaAtual);
}

//WWWWWWWWWW*********************************************************************************
// Função: enviaTelaStatus
// Data  : 05/04/2019 11:35
//WWWWWWWWWW*********************************************************************************

void enviaTelaStatus(String typeStatus) 
{
  statusAtual = typeStatus;
  enviaTela(true);
  statusAtual = F("Void");
}

//WWWWWWWWWW*********************************************************************************
// Função: resetEnviosTela
// Data  : 08/04/2019 09:20
//WWWWWWWWWW*********************************************************************************

void resetEnviosTela(void ) 
{
  opcaoAtual = F("Void");
  statusAtual = F("Void");
  entradaAtual = F("Void");
}

//WWWWWWWWWW*********************************************************************************
// Função: clearTimers
// Data  : 08/04/2019 09:20
//WWWWWWWWWW*********************************************************************************

void clearTimers(void ) 
{
  _contaTempo = false;

  valorTempoManual = 0;
  tempoRestante = 0;
  zeraTempos();
}

//WWWWWWWWWW*********************************************************************************
// Função: loadTimers
// Data  : 26/06/2019 11:43
//WWWWWWWWWW*********************************************************************************

void loadTimers(void )
{
  // Carrega o temporizador de envio de leitura AC
  wdtSendReadAC = configGeral.timeSendReadAC;
  // Carrega o temporizador de envio de temperatura
  wdtSendTemp = configGeral.timeSendTemp;
}

//WWWWWWWWWW*********************************************************************************
// Função: loadMsgChangeTimer
// Data  : 04/11/2019 08:30
//WWWWWWWWWW*********************************************************************************

void loadMsgChangeTimer(void ) 
{
  #if(DISPLAY_TYPE == DISPLAY_LCD_PRL || DISPLAY_TYPE == DISPLAY_LCD_I2C)
    // Reinicia o temporizador de troca de mensagens 
    wdtChangeMsg = TIME_CHANGE_MSG; _changeMsg = true;
  #endif
}

//WWWWWWWWWW*********************************************************************************
// Função: controlPIDTasks
// Data  : 16/12/2019 11:25
//WWWWWWWWWW*********************************************************************************

void controlPIDTasks(void )
{
  // O PID só trabalha na brassagem; fora dela fica parado e zerado
  if (configGeral.statusPID != _ENABLE || passoMaquina != mLOOP_BRASSAGEM || 
      falhaAquecimento != AQUECIMENTO_OK || isnan(mediaTemperature))
  {
    myPID.SetMode(MANUAL);
    Output = 0;
    return;
  }

  // Alvo do patamar atual e ajustes salvos na configuração
  Input = mediaTemperature;
  Setpoint = patamar[numPatamar].temperaturaMax;
  myPID.SetOutputLimits(0, MAX_SAIDA_PID);
  myPID.SetTunings(configGeral.kpPID, configGeral.kiPID, configGeral.kdPID);
  myPID.SetMode(AUTOMATIC);

  // Aqui só calcula: quem aciona o SSR é "disparaAquecimento"
  myPID.Compute();
}