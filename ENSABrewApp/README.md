# ENSABrew: aplicativo Android / Android app

[Português](#pt-br) · [English](#english)

## PT-BR

Aplicativo para acompanhar a brassagem no ENSABrew-100A, montar e enviar receitas e mudar os ajustes. O equipamento continua
funcionando sozinho, sem celular e sem internet: perder a conexão só interrompe as notícias, nunca a receita.

### Usar

1. Instalar o APK no celular (Android 8 ou mais novo).
2. Na primeira vez, parear o módulo HC-05/HC-06 no Bluetooth do celular. O aplicativo abre essa tela.
3. Escolher o equipamento. Nas próximas vezes ele conecta sozinho, sem senha e sem digitar o número de série.

| Tela | O que faz |
| --- | --- |
| Brassagem | Temperatura, etapa, tempo que falta e receita inteira. Avisa com som e vibração quando é hora do malte, da fervura, de cada adição, do whirlpool e do descanso, e confirma pelo celular. Se o aquecimento for bloqueado, diz o motivo e o que conferir. Também para a brassagem |
| Receitas | Mostra as do equipamento (até 5) e as guardadas no celular. Monta, edita, envia, apaga e inicia. Depois de enviar, lê de volta e confere |
| Ajustes | Intervalos de atualização e, em "Avançado", potência perto do alvo, máximo de patamares, aviso de falta de energia, fator do medidor de água e PID |

"Ver uma demonstração" abre o aplicativo com um equipamento simulado, na velocidade real ou 20 vezes mais rápido.

O celular guarda só as receitas que o usuário pedir, o último equipamento e a receita em andamento. Não há histórico de brassagens.

### Limites conhecidos

- Só Bluetooth clássico (HC-05/HC-06), que o iPhone não aceita. Um módulo BLE pede apenas outra classe em `src/link/`.
- Quem conecta no meio da brassagem vê na hora a confirmação pendente, e a temperatura ou a etapa assim que o equipamento enviar.
  Com firmware anterior a 28/12/2026, que depois do malte responde `E14` a toda consulta, o aplicativo pede para olhar o visor.
- Aquecimento bloqueado só volta com ENTER no equipamento, depois de resolver o problema; o celular não religa.
- Firmware anterior a 28/12/2026 não envia o motivo do bloqueio nem a pergunta "Iniciar Descanso?" (receita sem whirlpool): o
  aplicativo mostra que o tempo parou e manda olhar o visor.
- Com a tela do celular apagada os avisos podem não tocar. Durante a brassagem o aplicativo mantém a tela acesa.

### Desenvolver

Node 22.12 ou mais novo. Para o APK, também JDK 17 e Android SDK 34 (`JAVA_HOME` e `ANDROID_HOME`).

```bash
npm ci
npm test                 # regras, protocolo e equipamento simulado
npm run screens          # telas no Chrome, com a demonstração
npm run sync             # interface dentro do projeto Android
cd android && ./gradlew testReleaseUnitTest assembleRelease
```

O APK sai em `android/app/build/outputs/apk/release/`. A chave fica fora do git: `android/ensabrew-release.jks` e
`android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). **Guardar cópia dos dois**: sem eles não há
como atualizar o aplicativo já instalado. A versão é a do `package.json`.

| Caminho | Conteúdo |
| --- | --- |
| `src/core/` | Receita, protocolo, estado da brassagem e simulador, sem tela |
| `src/link/` | Bluetooth e demonstração |
| `src/pages/` | Telas em Vue/Quasar |
| `android/.../BluetoothLink.java` | Porta serial por Bluetooth |
| `test/` | Testes |

O simulador é conferido com o firmware verdadeiro, compilado para o PC: `run_app.py`, em `ENSATestBench/projects/ENSABrew-100A`, roda
`test/equipment*.test.js` nos dois e compara todas as mensagens.

O Capacitor está na versão 6 porque as seguintes pedem JDK 21.

## English

App to follow the brew on the ENSABrew-100A, make and send recipes and change the settings. The equipment keeps working on its own,
without phone or internet: losing the connection only stops the news, never the recipe.

### Using it

1. Install the APK on the phone (Android 8 or newer).
2. The first time, pair the HC-05/HC-06 module in the Bluetooth settings of the phone. The app opens that screen.
3. Choose the equipment. From then on it connects by itself, with no password and no serial number to type.

| Screen | What it does |
| --- | --- |
| Brassagem (brew) | Temperature, stage, time left and the whole recipe. Sound and vibration when it is time for the malt, the boil, each addition, the whirlpool and the rest, confirmed from the phone. If the heating is blocked, it tells why and what to check. It also stops the brew |
| Receitas (recipes) | The ones in the equipment (up to 5) and the ones kept in the phone. Makes, edits, sends, deletes and starts. After sending, reads back and compares |
| Ajustes (settings) | Update intervals and, under "Avançado", power close to the target, most mash steps, mains failure warning, water meter factor and PID |

"Ver uma demonstração" opens the app with simulated equipment, at real speed or 20 times faster.

The phone keeps only the recipes the user asks for, the last equipment and the recipe in progress. There is no brew history.

### Known limits

- Classic Bluetooth only (HC-05/HC-06), which the iPhone does not accept. A BLE module needs only another class in `src/link/`.
- Whoever connects in the middle of a brew sees the pending confirmation at once, and the temperature or the stage as soon as the
  equipment sends it. With firmware from before 28/12/2026, which answers `E14` to every query after the malt, the app asks to look
  at the display.
- Blocked heating only comes back with ENTER at the equipment, after the problem is solved; the phone does not turn it on again.
- Firmware from before 28/12/2026 does not send the reason of the block nor the "Iniciar Descanso?" question (recipe without
  whirlpool): the app shows that the time stopped and asks to look at the display.
- With the phone screen off the warnings may not sound. During a brew the app keeps the screen on.

### Development

Node 22.12 or newer. For the APK, also JDK 17 and Android SDK 34 (`JAVA_HOME` and `ANDROID_HOME`).

```bash
npm ci
npm test                 # rules, protocol and simulated equipment
npm run screens          # screens in Chrome, with the demonstration
npm run sync             # interface into the Android project
cd android && ./gradlew testReleaseUnitTest assembleRelease
```

The APK goes to `android/app/build/outputs/apk/release/`. The key stays outside git: `android/ensabrew-release.jks` and
`android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). **Keep a copy of both**: without them an
installed app cannot be updated. The version is the one in `package.json`.

| Path | Contents |
| --- | --- |
| `src/core/` | Recipe, protocol, brew state and simulator, without screens |
| `src/link/` | Bluetooth and demonstration |
| `src/pages/` | Vue/Quasar screens |
| `android/.../BluetoothLink.java` | Serial port over Bluetooth |
| `test/` | Tests |

The simulator is checked against the real firmware, compiled for the PC: `run_app.py`, in `ENSATestBench/projects/ENSABrew-100A`, runs
`test/equipment*.test.js` on both and compares every message.

Capacitor stays on version 6 because the following ones need JDK 21.
