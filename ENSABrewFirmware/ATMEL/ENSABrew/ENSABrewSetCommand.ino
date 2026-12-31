//*******************************************************************************************
// Arquivo C/C++ do Projeto Controlador de Patamares -- ENSABrewControll
//-------------------------------------------------------------------------------------------
//
// Arquivo: ENSABrewSetCommand.ino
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
// Função: comandoLiberadoEmProcesso
// Data  : 24/12/2026
//WWWWWWWWWW*********************************************************************************

boolean comandoLiberadoEmProcesso(byte cmd) 
{
  // Comandos que não mudam a etapa, a receita nem o controle do aquecimento
  switch (cmd) 
  {
    case 0x00: // Conexão com o APP
    case 0x05: // VIRTUAL KEY
    case 0x0C: // Solenóides
    case 0x0D: // Fator de calibração
    case 0x0E: // Tempo de envio da leitura AC
    case 0x0F: // Tempo de envio da temperatura
      return(true);
    default:
      return(false);
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: desligaSolenoide - Ordem de fechar uma solenóide, aceita também depois da queda do malte
// Data  : 31/12/2026
//WWWWWWWWWW*********************************************************************************

boolean desligaSolenoide(byte cmd, JsonObject dataObject) 
{
  return (cmd == 0x0C && !dataObject[F("action")].isNull() && dataObject[F("action")].as<long>() == LOW);
}

//WWWWWWWWWW*********************************************************************************
// Função: requestCommand
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void requestCommand(int type, byte cmd, JsonObject dataObject) 
{
  if((_derrubaMalte && cmd != 0x05 && !desligaSolenoide(cmd, dataObject)) || 
     (processoEmAndamento() && !comandoLiberadoEmProcesso(cmd))) 
  {
    code = F("E14");
    setJsonData(type, cmd);
  }
  else {
    switch (cmd) 
    {
      case 0x00:
        confirmConnectionAPP();
        break;
        
      case 0x01:
        criaEditaReceitaRemota(type, cmd, dataObject, _CRIAR_RECEITA);
        break;

      case 0x02:
        criaEditaReceitaRemota(type, cmd, dataObject, _EDITAR_RECEITA);
        break;

      case 0x03:
        apagaReceitaRemota(type, cmd, dataObject);
        break;

      case 0x04:
        executaBrassagemRemota(type, cmd, dataObject);
        break;

      case 0x05: // VIRTUAL KEY
        virtualKeyPad(dataObject);
        responseRemoteControl(cmd);
        break;

      case 0x06:
        respondeConfigRemota(type, cmd, remoteMaxPatamar(dataObject));
        break;

      case 0x07:
        // Graus por minuto: nenhum controle usa. Aceita do APP antigo, sem gravar nem mudar de tela
        responseRemoteControl(cmd);
        break;

      case 0x08:
        respondeConfigRemota(type, cmd, remoteSetPWM(dataObject));
        break;

      case 0x09:
          // Se o uso das funções do relógio estiver habilitada, gera e utiliza a função
          #ifdef FUNCTIONS_CLOCK
            remoteSetDateAndTime(dataObject);
            responseRemoteControl(cmd);
          #endif
        break;

      case 0x0A:
        remoteCleaningEeprom(type, cmd);
        break;

      case 0x0B:
        remoteSetTempoEnvioBrassagem(dataObject);
        responseRemoteControl(cmd);
        break;

      case 0x0C:
        respondeConfigRemota(type, cmd, remoteSolenoidAction(dataObject));
        break;

      case 0x0D:
        respondeConfigRemota(type, cmd, remoteAdjustCalFactor(dataObject));
        break;

      case 0x0E:
        remoteConfigReadAC(dataObject);
        responseRemoteControl(cmd);
        break;

      case 0x0F:
        remoteConfigSendTemp(dataObject);
        responseRemoteControl(cmd);
        break;

      case 0x10:
        remoteConfigPID(dataObject);
        responseRemoteControl(cmd);
        break;

      case 0xFF:
        setIdModule(dataObject);
        break;

      default:
        passoMaquina = mSTANDBY;
        code = F("E8"); // requestCommand: Unknown
        setJsonData(type, cmd);
        break;
    }
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: respondeConfigRemota
// Data  : 24/12/2026
//WWWWWWWWWW*********************************************************************************

void respondeConfigRemota(int type, byte cmd, boolean auxAceito) 
{
  if (auxAceito)
    responseRemoteControl(cmd);
  else 
  {
    code = F("E2"); // Valor fora da faixa: configuração mantida
    setJsonData(type, cmd);
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: remoteMaxPatar
// Data  : 03/01/2019 10:30
//WWWWWWWWWW*********************************************************************************

boolean remoteMaxPatamar(JsonObject dataObject) 
{
  int auxValor = dataObject[F("maxPatamar")].as<int>();
  if (auxValor < MIN_PATAMAR || auxValor > MAX_PATAMAR)
    return(false);
  configGeral.qtdeMaxPatamar = auxValor;
  // Armazena a configuração
  salvaConfigGeral(_CONFIG_SOCKET);
  passoMaquina = mMENU;
  return(true);
}

//WWWWWWWWWW*********************************************************************************
// Função: remoteSetPWM
// Data  : 03/01/2019 10:30
//WWWWWWWWWW*********************************************************************************

boolean remoteSetPWM(JsonObject dataObject) 
{
  int auxValor = dataObject[F("setPWM")].as<int>();
  if (auxValor < MIN_PWM_SETPOINT || auxValor > MAX_PWM)
    return(false);
  configGeral.pwmSetpoint = auxValor;
  // Armazena a configuração
  salvaConfigGeral(_CONFIG_SOCKET);
  passoMaquina = mMENU;
  return(true);
}

//WWWWWWWWWW*********************************************************************************
// Função: remoteSetDateAndTime
// Data  : 03/01/2019 10:30
//WWWWWWWWWW*********************************************************************************

// Se o uso das funções do relógio estiver habilitada, gera e utiliza a função
#ifdef FUNCTIONS_CLOCK

void remoteSetDateAndTime(JsonObject dataObject) 
{
  byte zero = 0x00;
  byte segundos = dataObject[F("segundos")].as<byte>();            
  byte minutos = dataObject[F("minutos")].as<byte>();             
  byte horas = dataObject[F("horas")].as<byte>();            
  byte diadasemana = dataObject[F("diaDaSemana")].as<byte>();       
  byte diadomes = dataObject[F("diaDoMes")].as<byte>();         
  byte mes = dataObject[F("mes")].as<byte>();              
  byte ano = dataObject[F("ano")].as<byte>();              

  Wire.beginTransmission(ADDRESS_DS1307);
  Wire.write(zero);
  Wire.write(converteParaBCD(segundos));
  Wire.write(converteParaBCD(minutos));
  Wire.write(converteParaBCD(horas));
  Wire.write(converteParaBCD(diadasemana));
  Wire.write(converteParaBCD(diadomes));
  Wire.write(converteParaBCD(mes));
  Wire.write(converteParaBCD(ano));
  Wire.write(zero);               //Start no CI
  Wire.endTransmission();

  passoMaquina = mMENU;
}

#endif // #ifdef FUNCTIONS_CLOCK

//WWWWWWWWWW*********************************************************************************
// Função: remoteSetTempoEnvioBrassagem
// Data  : 12/02/2019 10:45
//WWWWWWWWWW*********************************************************************************

void remoteSetTempoEnvioBrassagem(JsonObject dataObject) 
{
  configGeral.tempoEnvioBrassagem = dataObject[F("setTime")].as<int>();
  // Armazena a configuração
  salvaConfigGeral(_CONFIG_SOCKET);
  passoMaquina = mMENU;
}

//WWWWWWWWWW*********************************************************************************
// Função: setIdModule
// Data  : 12/03/2019 09:40
//WWWWWWWWWW*********************************************************************************

void setIdModule(JsonObject dataObject) 
{
  const char* auxKey = dataObject[F("key")];
  if(auxKey != NULL && strcmp(auxKey, configGeral.authKey) == 0) 
  {
    const char* auxIdModule = dataObject[F("newId")];
    if(auxIdModule != NULL)
    {
      strncpy(configGeral.idModule, auxIdModule, sizeof(configGeral.idModule) - 1);
      configGeral.idModule[sizeof(configGeral.idModule) - 1] = '\0';
    }
    // Armazena a configuração
    salvaConfigGeral(_CONFIG_SOCKET);
    passoMaquina = mMENU;
    responseRemoteControl(0xFF);
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: remoteSolenoidAction
// Data  : 03/01/2019 10:30
//WWWWWWWWWW*********************************************************************************

boolean remoteSolenoidAction(JsonObject dataObject) 
{
  // Verifica o solenóide à sofrer a ação
  long auxSolenoid = dataObject[F("solenoid")].as<long>(); 
  if(auxSolenoid != SOLENOID1 && auxSolenoid != SOLENOID2)
    return(false);

  // Pino de acionamento do solenoid
  uint8_t auxSolenoidPin = (auxSolenoid == SOLENOID1) ? PINO_SOLENOIDE1 : PINO_SOLENOIDE2;

  // Desligar vale sempre, com qualquer tempo
  long auxAction = dataObject[F("action")].as<long>();
  if(auxAction == LOW)
  {
    digitalWrite(auxSolenoidPin, LOW);
    wdtActionSolenoid[auxSolenoid] = 0;
    return(true);
  }

  // O temporizador tem 8 bits: 256 virava 0 e deixava a saída ligada sem tempo, e um tipo 
  // desconhecido nunca contava. Tempo 0 é o acionamento sem temporização do protocolo
  long auxTime = dataObject[F("operatingTime")].as<long>();
  long auxTimerType = dataObject[F("timerType")].as<long>();
  if(auxAction != HIGH || auxTime < 0 || auxTime > 255 ||
     auxTimerType < TIMER_IN_MILISECONDS || auxTimerType > TIMER_IN_MINUTES)
    return(false);

  // Tipo, tempo e saída mudam juntos: a interrupção não pode contar no meio da troca
  uint8_t auxSREG = SREG;
  cli();
  timerTypeSolenoid[auxSolenoid] = auxTimerType; 
  wdtActionSolenoid[auxSolenoid] = auxTime;
  digitalWrite(auxSolenoidPin, HIGH);
  SREG = auxSREG;
  return(true);
}

//WWWWWWWWWW*********************************************************************************
// Função: remoteAdjustCalFactor
// Data  : 19/09/2019 14:49
//WWWWWWWWWW*********************************************************************************

boolean remoteAdjustCalFactor(JsonObject dataObject) 
{
  // Sinaliza o tipo de ajuste do fator: direto ou automático
  boolean auxTypeAdjust;

  // Recebe o valor direto do fator de calibração
  float auxAdjustCalFactor = dataObject[F("calFactor")].as<float>(); 
  
  /*
    Se o fator de calibração vier zerado, quer dizer que 
    o ajuste será feito automaticamente, logo, se faz a 
    leitura dos litros inseridos (real)
  */
  
  if (auxAdjustCalFactor == 0) 
  {
    // Sinaliza ajuste automático
    auxTypeAdjust = _AUTO_ADJUSTMENT;
    // Lê os litros reais inseridos
    auxAdjustCalFactor = dataObject[F("realLiters")].as<float>(); 
  }
  // Se não, quer dizer que o valor do fator será inserido diretamente
  else 
  {
    // Sinaliza ajuste direto
    auxTypeAdjust = _MANUAL_ADJUSTMENT;
  }
  
  // Ajusta o fator de calibração
  return(adjustCalFactor(auxAdjustCalFactor, auxTypeAdjust, _CONFIG_SOCKET));

}

//WWWWWWWWWW*********************************************************************************
// Função: remoteConfigReadAC
// Data  : 19/09/2019 14:49
//WWWWWWWWWW*********************************************************************************

void remoteConfigReadAC(JsonObject dataObject) 
{
  // Recebe o valor do tempo de envio da leitura AC
  configGeral.timeSendReadAC = dataObject[F("time")].as<int>();
  // Carrega o temporizador com o novo tempo
  wdtSendReadAC = configGeral.timeSendReadAC;
  // Armazena a configuração
  salvaConfigGeral(_CONFIG_SOCKET);
}

//WWWWWWWWWW*********************************************************************************
// Função: remoteConfigSendTemp
// Data  : 19/09/2019 14:49
//WWWWWWWWWW*********************************************************************************

void remoteConfigSendTemp(JsonObject dataObject) 
{
  // Recebe o valor do tempo de envio da temperatura
  configGeral.timeSendTemp = dataObject[F("time")].as<int>();
  // Carrega o temporizador com o novo tempo
  wdtSendTemp = configGeral.timeSendTemp;
  // Armazena a configuração
  salvaConfigGeral(_CONFIG_SOCKET);
}

//WWWWWWWWWW*********************************************************************************
// Função: remoteConfigPID
// Data  : 16/12/2019 12:10
//WWWWWWWWWW*********************************************************************************

void remoteConfigPID(JsonObject dataObject) 
{
  // Configura o PID
  configGeral.statusPID = dataObject[F("status")].as<int>();
  configGeral.kpPID = dataObject[F("kp")].as<float>();
  configGeral.kiPID = dataObject[F("ki")].as<float>();
  configGeral.kdPID = dataObject[F("kd")].as<float>();
  // Armazena a configuração
  salvaConfigGeral(_CONFIG_SOCKET);
}

//WWWWWWWWWW*********************************************************************************
// Função: respondeRemoteControl
// Data  : 03/01/2019 10:30
//WWWWWWWWWW*********************************************************************************

void responseRemoteControl(byte cmd) 
{
  // Informações sobre o dado (tipo do cabeçalho, tipo do dado e tamanho do dado)
  uint8_t auxInfoData[3] = {_HEADER_SET, _SET_RESPONSE, 1};
  // Número do comando
  String auxSendData = String(cmd, HEX);
  // Letra maiúscula
  auxSendData.toUpperCase();

  // Envia o dado ao APP
  sendDataAPP(&auxInfoData[0], &auxSendData);
}
