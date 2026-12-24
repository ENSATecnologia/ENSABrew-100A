// ------------------------------------------------------------------------------------------------------------------------- //
// Logger ENSABrew - ENSA Tecnologia
// ------------------------------------------------------------------------------------------------------------------------- //

const msgLine = "\n ****************************************************************************************** \n";

console.log("\n");
console.log(" ****************************************************************************************** ");
console.log(" *                                                                                        * ");
console.log(" *                            Logger ENSABrew - ENSA Tecnologia                           * ");
console.log(" *                                                                                        * ");
console.log(" ****************************************************************************************** \n");

const fs = require("fs").promises;
const path = require("path");
const net = require("net");
const readline = require("readline").createInterface({
	input: process.stdin,
	output: process.stdout
});

// Pasta dos arquivos de log, ao lado deste programa
const logFolder = path.join(__dirname, "FileLogs");
// Limite do que fica guardado de um pacote ainda incompleto
const maxPendingData = 4096;

// Ultimo arquivo usado, oferecido quando o equipamento se reconecta
let lastFile = "";
// Uma pergunta por vez, mesmo com mais de um equipamento conectando
let actualQuestion = Promise.resolve();

function inputFileName()
{
	actualQuestion = actualQuestion.then(() => new Promise((resolve) =>
	{
		const ask = () => readline.question(" -> Digite o nome do arquivo" + (lastFile ? " (ENTER = " + lastFile + ")" : "") + ": ", (answer) =>
		{
			answer = path.basename(answer.trim()).replace(/[<>:"/\\|?*]/g, "_");

			if(answer !== "")
				lastFile = answer + ".txt";
			else if(lastFile === "")
				return ask();

			console.log(msgLine);
			console.log(" ----------                     Log de Brassagem em Andamento                    ---------- ");
			console.log(msgLine);

			resolve(lastFile);
		});

		ask();
	}));

	return actualQuestion;
}

function formatNumber(number)
{
	number = parseInt(number, 10);
	if(number < 10) number = "0" + number;
	return number;
}

function actualTimeStamp()
{
	let time = new Date();
	let currentTime = formatNumber(time.getHours()) + ":" +
					  formatNumber(time.getMinutes()) + ":" +
					  formatNumber(time.getSeconds());
	let currentDate = formatNumber(time.getDate()) + "/" +
					  formatNumber(time.getMonth() + 1) + "/" +
					  time.getFullYear();

	return currentDate + " - " + currentTime + ": ";
}

function timeInMinutes(seconds)
{
	return formatNumber(seconds / 60) + ":" + formatNumber(seconds % 60);
}

function formatData(auxData)
{
	auxData = (auxData || "").trim();

	if(auxData.substring(0, 2) === "kp")
		return "#KP";

	let auxSlipValues = auxData.split("|");
	let validData = auxSlipValues.length >= 7 && auxSlipValues.every((element) => element !== undefined && element !== "");

	if(!validData)
		return "#ERRO";

	if(auxSlipValues[1] === "P")
		auxSlipValues[1] = "SETPOINT";
	else
		auxSlipValues[1] = "RAMPA   ";

	auxSlipValues[2] = formatNumber(auxSlipValues[2]);
	auxSlipValues[5] = timeInMinutes(auxSlipValues[5]);
	auxSlipValues[6] = formatNumber(auxSlipValues[6]);

	return auxSlipValues.join("|");
}

// Dados de brassagem em JSON, do firmware ENSABrew (ver "sendDataAPP" no firmware)
function formatJson(auxData)
{
	let data;

	try { data = JSON.parse(auxData); }
	catch(err) { return "#ERRO"; }

	if(data.header !== "4E")
		return "#ERRO";

	// Patamares: a unica etapa que envia a temperatura. "status": 1 = rampa, 2 = patamar
	if(data.patamar !== undefined)
	{
		let step = { "1": "RAMPA   ", "2": "SETPOINT" }[data.status] || "FASE " + data.status + "  ";
		return [step, formatNumber(data.patamar), data.temp, data.pwm, data.speed, data.tempo].join("|");
	}

	if(data.nAdicao !== undefined)
		return ["FERVURA ", formatNumber(data.nAdicao), data.proximo, data.pwm, data.tempo].join("|");

	if(data.nWhirlpool !== undefined)
		return ["WHIRLPOOL", formatNumber(data.nWhirlpool), data.proximo, data.tempo].join("|");

	if(data.nDescanso !== undefined)
		return ["DESCANSO", formatNumber(data.nDescanso), data.proximo, data.tempo].join("|");

	// Telas, eventos, respostas e keep alive nao fazem parte do log
	return "#KP";
}

// Posicao do fim do objeto JSON que comeca em data[0], ou -1 se ainda nao chegou inteiro
function endOfJson(data)
{
	let depth = 0, insideString = false;

	for(let i = 0; i < data.length; i++)
	{
		if(insideString)
		{
			if(data[i] === "\\") i++;
			else if(data[i] === '"') insideString = false;
		}
		else if(data[i] === '"') insideString = true;
		else if(data[i] === "{") depth++;
		else if(data[i] === "}" && --depth === 0) return i;
	}

	return -1;
}

// Separa os pacotes completos: JSON do firmware ENSABrew, que vem em varias linhas e sem 
// separador entre um e outro, ou linhas com "|" do firmware BuffaloBeer
function splitPackets(data)
{
	let packets = [];

	while((data = data.trimStart()) !== "")
	{
		let end;

		if(data[0] === "{")
		{
			end = endOfJson(data) + 1;

			// Se um novo pacote comeca antes do fim deste, este perdeu dados no caminho
			let next = data.slice(1).search(/\{\s*"header"/) + 1;
			if(next > 0 && (end === 0 || next < end))
				end = next;
		}
		else
		{
			end = data.search(/[\r\n{]/);
			if(end === -1) end = 0;
		}

		// Ainda incompleto, aguarda o resto
		if(end === 0)
			break;

		packets.push(data.slice(0, end));
		data = data.slice(end);
	}

	return { packets, pendingData: data };
}

async function storeLog(auxMyFile, dataSend)
{
	try
	{
		await fs.mkdir(logFolder, { recursive: true });
		await fs.appendFile(path.join(logFolder, auxMyFile), dataSend + "\r\n", { encoding: "utf-8", flag: "a+" });
	}
	catch(err)
	{
		console.log(" # ERRO # -> Ha algum problema com o arquivo!");
	}
}

const myServer = net.createServer(function (device)
{
	console.log(" ----------                        ENSABrew esta conectado                       ---------- ");
	console.log(msgLine);

	// Cada conexao tem o seu arquivo e os seus dados. O que chegar antes 
	// de o nome do arquivo ser digitado aguarda e e gravado em seguida
	let pendingData = "";
	let lastStore = inputFileName();

	device.setEncoding("utf8");

	device.on("data", function (msg)
	{
		let received = splitPackets(pendingData + msg);
		pendingData = received.pendingData;

		if(pendingData.length > maxPendingData)
		{
			console.log(" # ERRO # -> Pacote excedeu o limite do logger!");
			pendingData = "";
		}

		received.packets.forEach((packet) =>
		{
			let auxData = packet[0] === "{" ? formatJson(packet) : formatData(packet);
			if(auxData === "#KP")
				return;

			if(auxData === "#ERRO")
			{
				console.log(" # ERRO # -> Pacote invalido descartado: " + packet.replace(/\s+/g, " ").slice(0, 80));
				return;
			}

			let dataLog = actualTimeStamp() + auxData;
			console.log(" -> " + dataLog);
			lastStore = lastStore.then((myFile) => storeLog(myFile, dataLog).then(() => myFile));
		});
	});

	device.on("close", function()
	{
		device.end();
		console.log("\n" + msgLine);
		console.log(" ----------                         ENSABrew Desconectado                        ---------- ");
		console.log(msgLine);
	});

	device.on("error", function()
	{
		device.end();
	});
});

const auxServer = require("./conectionPort");
const serverPort = auxServer.conectionPort;

myServer.listen({ port: serverPort });
console.log(" ----------                   Servidor escutando na porta: " + serverPort + "                  ---------- ");
console.log(msgLine);
