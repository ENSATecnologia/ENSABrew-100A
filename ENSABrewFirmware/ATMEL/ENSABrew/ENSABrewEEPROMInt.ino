//*******************************************************************************************
// Arquivo C/C++ do Projeto Controlador de Patamares -- ENSABrewControll
//-------------------------------------------------------------------------------------------
//
// Arquivo: ENSABrewEEPROMInt.ino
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
// Função: clearEeprom
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void clearEeprom(void ) 
{
  if (ERASE_EEPROM_USER) 
  {
    disableInterrupts(); // Disable interrupts
    for (register int i = NETEEPROM_END; i < END_CONFIG; i++)
      EEPROM.write(i, -1);
    enableInterrupts(); // Enable interrupts
  }
  if (ERASE_EEPROM_CONFIG) 
  {
    disableInterrupts(); // Disable interrupts
    for (register int i = END_CONFIG; i < EEPROM.length(); i++)
      EEPROM.write(i, -1);
    enableInterrupts(); // Enable interrupts
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: migraConfigAntiga
// Data  : 24/12/2026
// Aproveita a configuração gravada pelo firmware antigo, em que "idModule" vinha logo depois do
// PID, na posição que hoje é de "authKey", e a chave e as senhas eram fixas no programa. Só muda
// a configuração em memória: a EEPROM passa ao formato atual quando o usuário salvar algo
//WWWWWWWWWW*********************************************************************************

void migraConfigAntiga(void ) 
{
  // No formato atual a senha do usuário sempre está gravada; no antigo, esta posição nunca foi escrita
  if((uint8_t)configGeral.senhaUser[0] != 0xFF)
    return;

  // Número de série na posição antiga
  char auxIdModule[sizeof(configGeral.idModule)];
  EEPROM.get(END_CONFIG + offsetof(ConfigGeral, authKey), auxIdModule);
  auxIdModule[sizeof(auxIdModule) - 1] = '\0';

  // Se o número de série já foi regravado na posição atual, vale o novo
  if((uint8_t)configGeral.idModule[0] == 0xFF)
    strcpy(configGeral.idModule, auxIdModule);

  // Mesmos valores que o firmware antigo usava
  strcpy(configGeral.authKey, "excENSA");
  strcpy(configGeral.senhaMaster, "4E");
  strcpy(configGeral.senhaUser, "1A");
}

//WWWWWWWWWW*********************************************************************************
// Função: leConfigGeral
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void leConfigGeral(void ) 
{
  disableInterrupts(); // Disable interrupts
  EEPROM.get(END_CONFIG, configGeral);
  if (configGeral.qtdeMaxPatamar == 255) 
  {
    configGeral.qtdeMaxPatamar = DEFAULT_MAX_PATAMAR;
    configGeral.grauPorMinuto = DEFAULT_GRAU_MINUTO;
    configGeral.pwmSetpoint = DEFAULT_PWM;
    configGeral.tempoEnvioBrassagem = 1; // 1 segundo
    configGeral.sampleTemperature = DEFAULT_SAMPLE_TEMP;
    configGeral.calFactor = 4.5; // Fator de calibração padrão
    configGeral.timeSendReadAC = 0;// Desabilitado por padrão
    configGeral.timeSendTemp = TIME_SEND_TEMPERATURE;

    configGeral.statusPID = _DISABLE;
    configGeral.kpPID = 2.0;
    configGeral.kiPID = 5.0;
    configGeral.kdPID = 1.0;

    strcpy(configGeral.authKey, "excENSA");
    strcpy(configGeral.senhaMaster, "4E");
    strcpy(configGeral.senhaUser, "1A");
    strcpy(configGeral.idModule, "1020ABC01");
  }
  else
    migraConfigAntiga();
  // Opção nunca gravada nesta placa
  if (configGeral.aqueceVazia != AQUECE_VAZIA_SIM)
    configGeral.aqueceVazia = AQUECE_VAZIA_NAO;
  if (configGeral.limiteLitros == 0 || configGeral.limiteLitros > MAX_LITROS)
    configGeral.limiteLitros = DEFAULT_LIMITE_LITROS;
  enableInterrupts(); // Enable interrupts
}

//WWWWWWWWWW*********************************************************************************
// Função: salvaConfigGeral
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void salvaConfigGeral(boolean auxCommand) 
{
  disableInterrupts(); // Disable interrupts
  EEPROM.put(END_CONFIG, configGeral);
  enableInterrupts(); // Enable interrupts

  // Se for configuração por MENU, envia a tela 
  if(auxCommand == _CONFIG_MENU)
  {
    bipOK();
    enviaTelaStatus(F("Configuracao salva"));
    printDisplay(F("  Configuracao  "), F("Salva, Sucesso!"), TEMPO_CONF);
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: limpaEeprom
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void limpaEeprom(void ) 
{
  // Se pressionou o botão ESC
  if(_keyPress && _KEY_ESC)
  { stResp = F("_"); passoMaquina = mMENU_CONFIGURACAO; return; }

  // Atualiza os passos
  if(passoAnterior != passoMaquina)
    passoAnterior = passoMaquina;
  
  // Se confirmou que deseja resetar a EEPROM
  if(auxResp)
  {
    // Pergunta se realmente vai limpar as receitas
    perguntaSimNao();

    // Se já respondeu
    if (_endString) 
    {
      // Reseta a flag de resposta
      _endString = false;
      // Faz o reset
      resetEEPROM();
      // Reseta a flag auxiliar de resposta
      auxResp = false;
    }
  }

  // Se ainda não respondeu sobre a limpeza da EEPROM
  else
  {
    // Pergunta se realmente deseja resetar a EEPROM
    perguntaSimNao();
    
    // Se já respondeu
    if (_endString && !auxResp) 
    {
      // Reseta a flag de resposta
      _endString = false;

      // Caso a resposta for não, retorna ao menu
      if (stResp == ST_RESP_NAO) 
      { stResp = F("_"); passoMaquina = mMENU_CONFIGURACAO; return; }

      // Caso o resposta for sim
      else if (stResp == ST_RESP_SIM) 
      {
        // Se houverem receitas armazenadas
        if(qtdeReceita != 0)
        {
          // Armazena a resposta sim para reset da EEPROM
          auxResp = true;
          // Carrega o temporizador de troca de mensagens 
          loadMsgChangeTimer();
          // Envia tela atual ao APP
          if(_connectedAPP)
            enviaTela(true);
        }
        // Se não houverem receitas armazenadas, limpa a EEPROM sem perguntar
        else
        {
          // Faz o reset
          resetEEPROM();
        }

        // Reseta a resposta
        stResp = F("_");
      }
    }
  }
}

//WWWWWWWWWW*********************************************************************************
// Função: resetEEPROM
// Data  : 16/01/2020  09:15
//WWWWWWWWWW*********************************************************************************

void resetEEPROM(void )
{
  // Envia tela de status e emite aviso sonoro
  enviaTelaStatus(F("Resetando EEPROM")); bipAcerto();
    
  #if(DISPLAY_TYPE == DISPLAY_LCD_PRL || DISPLAY_TYPE == DISPLAY_LCD_I2C)
   
    lcdClear(); lcdPrint(1,1,F("Aguarde...")); lcdWrite();
  
  #endif

  // Índice de limpeza da EEPROM - incluindo receitas
  uint16_t auxIndClearEEPROM = NETEEPROM_END;

  // -------------------------------------------------------------------------- //
  // Carrega os dados das receitas, para não excluí-las

  // Se respondeu que deseja não deseja apagar as receitas
  if(stResp == ST_RESP_NAO)
  {
    // Atualiza o índice auxiliar das receitas
    ind = qtdeReceita;
    // Carrega a última receita
    Receita receita = regReceita[ind];
    // Extrai a posição da última receita
    auxIndClearEEPROM = ind*sizeof(receita) + NETEEPROM_END;
  }

  // -------------------------------------------------------------------------- //

  // Disable interrupts
  disableInterrupts(); 
  
  // Auxilia no desenho dos '*' de avanço do processo de limpeza
  register uint8_t auxColuna = 1;
    
  // Auxiliar no controle do avanço do desenho (248 = (4096 - 115)/ 16)
  uint16_t auxDesign = 0;
  if(auxIndClearEEPROM > 248)
    auxDesign = auxIndClearEEPROM - 248;

  // Laço para limpeza da EEPROM
  for (uint16_t i = auxIndClearEEPROM; i < EEPROM.length(); i++)
  {
    // Limpa a posição de memória em questão
    wdt_reset(); // A limpeza completa passa do tempo do watchdog
    EEPROM.write(i, -1);

    // Algoritmo para desenhar '*' de avanço do processo de limpeza
    if(((i - auxDesign) == (248*auxColuna)) || (i - auxDesign) == 4050)
    {

      #if(DISPLAY_TYPE == DISPLAY_LCD_PRL || DISPLAY_TYPE == DISPLAY_LCD_I2C)
        
        lcdPrint(2, auxColuna, F("*")); lcdWrite();
        
      #endif

      auxColuna++;
    }
  }

  // Limpa o índice auxiliar das receitas 
  ind = 0;

  // Se apagou as receitas
  if(stResp == ST_RESP_SIM)
  {
    // Limpa a quantidade de receitas
    qtdeReceita = 0;
  }
  
  // Enable interrupts
  enableInterrupts(); 

  // Reseta a resposta
  stResp = F("_");
  // Altera o passo da máquina
  passoMaquina = mSTANDBY;
  // Lê e carrega as configurações de fábrica
  leConfigGeral();
}

//WWWWWWWWWW*********************************************************************************
// Função: remoteCleaningEeprom
// Data  : 03/01/2019 10:30
//WWWWWWWWWW*********************************************************************************

void remoteCleaningEeprom(int type, byte cmd) 
{
  passoMaquina = mLIMPA_EEPROM;
  passoAnterior = passoMaquina;
  enviaTela(true); bipAcerto();
  responseRemoteControl(cmd);
  
  #if(DISPLAY_TYPE == DISPLAY_LCD_PRL || DISPLAY_TYPE == DISPLAY_LCD_I2C)
    lcdClear();
    lcdPrint(1,1,F("Aguarde..."));
    lcdWrite();
  #endif

  disableInterrupts(); // Disable interrupts
  uint8_t auxColuna = 1;
  for (register int i = NETEEPROM_END; i < EEPROM.length(); i++)
  {
    wdt_reset(); // A limpeza completa passa do tempo do watchdog
    EEPROM.write(i, -1);
    if((i == (256*auxColuna)) || i == 4000)
    {
      #if(DISPLAY_TYPE == DISPLAY_LCD_PRL || DISPLAY_TYPE == DISPLAY_LCD_I2C)
        lcdPrint(2, auxColuna, F("*"));
        lcdWrite();
      #endif
        
      auxColuna++;
    }
  }
  enableInterrupts(); // Enable interrupts
  qtdeReceita = 0;
  passoMaquina = mSTANDBY;
  leConfigGeral();
}
