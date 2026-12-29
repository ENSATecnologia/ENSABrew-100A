//*******************************************************************************************
// Arquivo C/C++ do Projeto Controlador de Patamares -- ENSABrewControll
//-------------------------------------------------------------------------------------------
//
// Arquivo: ENSABrewStart.ino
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
// Função: desligaWatchdogInicial
// Data  : 24/12/2026
//WWWWWWWWWW*********************************************************************************

// Depois de um reset pelo watchdog ele continua ligado, com o tempo mínimo (15ms). O bootloader 
// do MegaCore já o desliga; aqui garante o mesmo em placa com outro bootloader ou sem ele
#ifdef __AVR__
void desligaWatchdogInicial(void ) __attribute__((naked, used, section(".init3")));
void desligaWatchdogInicial(void ) 
{
  MCUSR = 0;
  wdt_disable();
}
#endif

//WWWWWWWWWW*********************************************************************************
// Função: startI2c
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void startI2c(void) 
{
   Wire.begin(); // ajustaDataHoraManual();
}

//WWWWWWWWWW*********************************************************************************
// Função: startPorts
// Data  : 04/04/2017 13:45
//WWWWWWWWWW*********************************************************************************

void startPorts(void) 
{

  // ---------- RESET PINO BUZZER ---------- //
  
  pinMode(PINO_BUZZER, OUTPUT);
  digitalWrite(PINO_BUZZER, LOW); 
  noTone(PINO_BUZZER);

  // ---------- RESET PINO BUZZER ---------- //
  
  pinMode(ETH_CS, OUTPUT);
  digitalWrite(ETH_CS, LOW);
 
  pinMode(PINO_BUZZER, OUTPUT);
  digitalWrite(PINO_BUZZER, LOW);

  pinMode(PINO_SSR, OUTPUT);
  digitalWrite(PINO_SSR, LOW);

  pinMode(PINO_RELAY1, OUTPUT);
  digitalWrite(PINO_RELAY1, LOW);

  pinMode(PINO_SOLENOIDE1, OUTPUT);
  digitalWrite(PINO_SOLENOIDE1, LOW);

  pinMode(PINO_SOLENOIDE2, OUTPUT);
  digitalWrite(PINO_SOLENOIDE2, LOW);

  pinMode(LED_VERMELHO1, OUTPUT);
  digitalWrite(LED_VERMELHO1, LOW);

  pinMode(LED_VERMELHO2, OUTPUT);
  digitalWrite(LED_VERMELHO2, LOW);

  pinMode(LED_AMARELO, OUTPUT);
  digitalWrite(LED_AMARELO, LOW);

  pinMode(PINO_NIVEL1, INPUT);

  pinMode(PINO_NIVEL2, INPUT);

  pinMode(PINO_FLUXO, INPUT);

  pinMode(PINO_AC, INPUT);
}