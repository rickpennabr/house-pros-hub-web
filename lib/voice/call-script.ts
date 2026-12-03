/**
 * Everything ProBot says on a phone call, in English, Spanish and Portuguese.
 * Short sentences: they are heard once, not read.
 */

export type CallLang = 'en' | 'es' | 'pt';

export function callLang(value: string | null | undefined): CallLang {
  return value === 'es' || value === 'pt' ? value : 'en';
}

/** Twilio's voice and speech-recognition language for each. Amazon Polly neural voices. */
export const CALL_VOICE: Record<CallLang, { voice: string; language: string }> = {
  en: { voice: 'Polly.Joanna-Neural', language: 'en-US' },
  es: { voice: 'Polly.Lupe-Neural', language: 'es-US' },
  pt: { voice: 'Polly.Camila-Neural', language: 'pt-BR' },
};

interface Lines {
  recorded: string;
  welcome: string;
  greetPro: (name: string) => string;
  greetCustomer: (name: string) => string;
  askPin: string;
  askPinAgain: (left: number) => string;
  noPinTyped: string;
  verified: string;
  pickAccount: (names: string[]) => string;
  notSetUp: string;
  locked: string;
  securityFail: string;
  transferring: string;
  unknownCaller: string;
  homeownerHelp: string;
  pressZero: string;
  oneMoment: string;
  stillWorking: string;
  didNotHear: string;
  goodbyeSilent: string;
  anythingElse: string;
  goodbye: string;
  confirmInHub: string;
  emergency: string;
  slowAnswer: string;
  voicemail: string;
  voicemailThanks: string;
  busy: string;
  disabled: string;
  overLimit: string;
}

export const CALL_LINES: Record<CallLang, Lines> = {
  en: {
    recorded: 'This call may be recorded for quality.',
    welcome: 'Welcome to House Pros Hub. I am ProBot.',
    greetPro: (name) => `Hi ${name}, hope your day is going well! I assume you are here to enter the Hub and talk about your business. But before that, I need to make sure it is you.`,
    greetCustomer: (name) => `Hi ${name}, hope your day is going well! Before I open your account, I need to make sure it is you.`,
    askPin: 'Please type your 6 digit Phone PIN on the keypad.',
    askPinAgain: (left) => `That PIN did not match. You have ${left} ${left === 1 ? 'try' : 'tries'} left. Please type your 6 digit Phone PIN.`,
    noPinTyped: 'I did not get your PIN.',
    verified: 'Thank you, you are in. What can I do for you today?',
    pickAccount: (names) => `This number is on more than one account. ${names.map((name, index) => `For ${name}, press ${index + 1}.`).join(' ')}`,
    notSetUp: 'Phone access is not turned on for your account yet. Open the Hub, go to ProBot settings, and set your Phone PIN. Then call me again.',
    locked: 'For your security, phone access to this account is paused for a while after too many tries.',
    securityFail: 'I am sorry, for security reasons we cannot continue this conversation. I will transfer you to a person now. Have a blessed day, bye!',
    transferring: 'Sure, I will transfer you to a person now. One moment please.',
    unknownCaller: 'I do not recognize this number. If you have a Hub account, call me from the phone number on your account. I can also connect you with a person.',
    pressZero: 'Press 0 to talk to a person.',
    homeownerHelp: 'To find a pro or get a free estimate, visit house pros hub dot com, or stay on the line and I will connect you with a person.',
    oneMoment: 'One moment, let me check.',
    stillWorking: 'Still checking.',
    didNotHear: 'Sorry, I did not catch that. Could you say it again?',
    goodbyeSilent: 'I cannot hear you. Call me back anytime. Bye!',
    anythingElse: 'Anything else?',
    goodbye: 'Have a blessed day, bye!',
    confirmInHub: 'I prepared it for you. Open the Hub to review it and tap Confirm. For your security, nothing is saved or sent from a phone call.',
    emergency: 'If anyone is in danger, or you smell gas, see fire or flooding, please hang up and call 9 1 1 now.',
    slowAnswer: 'Sorry, that is taking too long. Please try again, or ask me something else.',
    voicemail: 'Nobody could take your call right now. Please leave a message after the tone, and we will call you back.',
    voicemailThanks: 'Thank you, we got your message. Bye!',
    busy: 'You are already on a call with me on another line. Bye!',
    disabled: 'Phone access is turned off for this account. Turn it back on in the Hub, under ProBot settings.',
    overLimit: 'You have used today\'s phone time with ProBot. You can keep going in the Hub app, or I can connect you with a person.',
  },
  es: {
    recorded: 'Esta llamada puede ser grabada por calidad.',
    welcome: 'Bienvenido a House Pros Hub. Soy ProBot.',
    greetPro: (name) => `¡Hola ${name}, espero que tu día vaya muy bien! Supongo que llamas para entrar al Hub y hablar de tu negocio. Pero antes, necesito confirmar que eres tú.`,
    greetCustomer: (name) => `¡Hola ${name}, espero que tu día vaya muy bien! Antes de abrir tu cuenta, necesito confirmar que eres tú.`,
    askPin: 'Por favor marca en el teclado tu PIN de teléfono de 6 dígitos.',
    askPinAgain: (left) => `Ese PIN no coincide. Te ${left === 1 ? 'queda 1 intento' : `quedan ${left} intentos`}. Marca tu PIN de 6 dígitos.`,
    noPinTyped: 'No recibí tu PIN.',
    verified: 'Gracias, ya estás dentro. ¿En qué te ayudo hoy?',
    pickAccount: (names) => `Este número está en más de una cuenta. ${names.map((name, index) => `Para ${name}, marca ${index + 1}.`).join(' ')}`,
    notSetUp: 'El acceso por teléfono no está activado en tu cuenta. Abre el Hub, ve a Ajustes de ProBot y crea tu PIN de teléfono. Luego llámame otra vez.',
    locked: 'Por tu seguridad, el acceso por teléfono a esta cuenta está en pausa por un rato después de muchos intentos.',
    securityFail: 'Lo siento, por razones de seguridad no podemos continuar esta conversación. Te transfiero ahora con una persona. ¡Que tengas un día bendecido, adiós!',
    transferring: 'Claro, te transfiero ahora con una persona. Un momento por favor.',
    unknownCaller: 'No reconozco este número. Si tienes cuenta en el Hub, llámame desde el número de tu cuenta. También puedo comunicarte con una persona.',
    pressZero: 'Marca 0 para hablar con una persona.',
    homeownerHelp: 'Para encontrar un pro o pedir un estimado gratis, visita house pros hub punto com, o quédate en la línea y te comunico con una persona.',
    oneMoment: 'Un momento, déjame revisar.',
    stillWorking: 'Sigo revisando.',
    didNotHear: 'Perdón, no te escuché bien. ¿Lo puedes repetir?',
    goodbyeSilent: 'No te escucho. Llámame cuando quieras. ¡Adiós!',
    anythingElse: '¿Algo más?',
    goodbye: '¡Que tengas un día bendecido, adiós!',
    confirmInHub: 'Ya lo preparé. Abre el Hub para revisarlo y pulsa Confirmar. Por tu seguridad, nada se guarda ni se envía desde una llamada.',
    emergency: 'Si alguien está en peligro, o hueles gas, ves fuego o inundación, cuelga y llama al 9 1 1 ahora.',
    slowAnswer: 'Perdón, está tardando mucho. Inténtalo otra vez o pregúntame otra cosa.',
    voicemail: 'Nadie pudo contestar ahora. Deja un mensaje después del tono y te llamamos.',
    voicemailThanks: 'Gracias, recibimos tu mensaje. ¡Adiós!',
    busy: 'Ya estás en otra llamada conmigo. ¡Adiós!',
    disabled: 'El acceso por teléfono está apagado en esta cuenta. Actívalo en el Hub, en Ajustes de ProBot.',
    overLimit: 'Ya usaste el tiempo de teléfono de hoy con ProBot. Puedes seguir en la app del Hub, o te comunico con una persona.',
  },
  pt: {
    recorded: 'Esta ligação pode ser gravada para fins de qualidade.',
    welcome: 'Bem-vindo ao House Pros Hub. Eu sou o ProBot.',
    greetPro: (name) => `Oi ${name}, espero que seu dia esteja ótimo! Imagino que você ligou para entrar no Hub e falar do seu negócio. Mas antes, preciso confirmar que é você.`,
    greetCustomer: (name) => `Oi ${name}, espero que seu dia esteja ótimo! Antes de abrir sua conta, preciso confirmar que é você.`,
    askPin: 'Por favor digite no teclado o seu PIN de telefone de 6 dígitos.',
    askPinAgain: (left) => `Esse PIN não confere. ${left === 1 ? 'Resta 1 tentativa' : `Restam ${left} tentativas`}. Digite seu PIN de 6 dígitos.`,
    noPinTyped: 'Não recebi o seu PIN.',
    verified: 'Obrigado, você entrou. Como posso ajudar hoje?',
    pickAccount: (names) => `Este número está em mais de uma conta. ${names.map((name, index) => `Para ${name}, digite ${index + 1}.`).join(' ')}`,
    notSetUp: 'O acesso por telefone ainda não está ativado na sua conta. Abra o Hub, vá em Ajustes do ProBot e crie o seu PIN de telefone. Depois me ligue de novo.',
    locked: 'Para sua segurança, o acesso por telefone a esta conta está pausado por um tempo depois de muitas tentativas.',
    securityFail: 'Sinto muito, por motivos de segurança não podemos continuar esta conversa. Vou transferir você para uma pessoa agora. Tenha um dia abençoado, tchau!',
    transferring: 'Claro, vou transferir você para uma pessoa agora. Um momento por favor.',
    unknownCaller: 'Não reconheço este número. Se você tem conta no Hub, me ligue do número da sua conta. Também posso transferir você para uma pessoa.',
    pressZero: 'Digite 0 para falar com uma pessoa.',
    homeownerHelp: 'Para encontrar um pro ou pedir um orçamento grátis, visite house pros hub ponto com, ou fique na linha que eu transfiro você para uma pessoa.',
    oneMoment: 'Um momento, deixa eu verificar.',
    stillWorking: 'Ainda verificando.',
    didNotHear: 'Desculpe, não entendi. Pode repetir?',
    goodbyeSilent: 'Não estou ouvindo você. Me ligue quando quiser. Tchau!',
    anythingElse: 'Mais alguma coisa?',
    goodbye: 'Tenha um dia abençoado, tchau!',
    confirmInHub: 'Já deixei pronto. Abra o Hub para revisar e toque em Confirmar. Para sua segurança, nada é salvo nem enviado por uma ligação.',
    emergency: 'Se alguém está em perigo, ou você sente cheiro de gás, vê fogo ou alagamento, desligue e ligue para o 9 1 1 agora.',
    slowAnswer: 'Desculpe, está demorando muito. Tente de novo ou me pergunte outra coisa.',
    voicemail: 'Ninguém pôde atender agora. Deixe uma mensagem depois do sinal e retornamos.',
    voicemailThanks: 'Obrigado, recebemos sua mensagem. Tchau!',
    busy: 'Você já está em outra ligação comigo. Tchau!',
    disabled: 'O acesso por telefone está desligado nesta conta. Ative de novo no Hub, em Ajustes do ProBot.',
    overLimit: 'Você já usou o tempo de telefone de hoje com o ProBot. Pode continuar no app do Hub, ou eu transfiro você para uma pessoa.',
  },
};

/** "talk to a person", "agent", "representative", "humano", "pessoa"… */
export function wantsHuman(text: string): boolean {
  // A phrase, not a word: "someone owes me" or "which person" must not transfer the call.
  if (/^\W*(human|operator|representative|agent|humano|operador|representante|agente|atendente)\W*$/i.test(text)) return true;
  return /\b(talk|speak|connect|transfer|put)\b[^.?!]{0,25}\b(human|person|agent|representative|operator|someone|somebody)\b|\b(real person|live agent)\b|\b(hablar|comunicar|transferir|pasar)\w*\b[^.?!]{0,25}\b(humano|persona|agente|alguien)\b|\b(falar|transferir|passar)\w*\b[^.?!]{0,25}\b(humano|pessoa|atendente|algu[eé]m)\b/i.test(text);
}

/** Danger words: the caller hears the 911 line first. */
export function soundsLikeEmergency(text: string): boolean {
  return /\b(gas leak|smell gas|fire|flood(?:ing)?|electrocut\w*|someone (?:is )?hurt|injur\w*|bleeding|fuga de gas|huele a gas|incendio|inundaci\w*|herido|vazamento de g[aá]s|cheiro de g[aá]s|inc[eê]ndio|alagamento|ferido)\b/i.test(text);
}

/** "bye", "that's all", "no thanks"… ends the call. */
export function saysGoodbye(text: string): boolean {
  return /^\s*(bye|goodbye|that'?s (?:all|it)|no(?:,)? thanks?(?: you)?|nothing else|i'?m good|adi[oó]s|eso es todo|nada m[aá]s|no gracias|tchau|s[oó] isso|nada mais|n[aã]o obrigad[oa])\W*$/i.test(text);
}
