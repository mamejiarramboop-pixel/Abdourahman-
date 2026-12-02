// index.js - Abdourahman WhatsApp AI Bot (Baileys, lightweight)
const crypto = require("crypto");
const pino = require("pino");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
} = require("@whiskeysockets/baileys");
const config = require("./config");

const startedAt = Date.now();
const state = { mode: config.MODE, autoReply: config.AUTO_REPLY };
const PREFIX = config.PREFIX;

// ───────────── small-caps helper ─────────────
const SC = {
  a: "ᴀ", b: "ʙ", c: "ᴄ", d: "ᴅ", e: "ᴇ", f: "ғ", g: "ɢ", h: "ʜ", i: "ɪ",
  j: "ᴊ", k: "ᴋ", l: "ʟ", m: "ᴍ", n: "ɴ", o: "ᴏ", p: "ᴘ", q: "ǫ", r: "ʀ",
  s: "s", t: "ᴛ", u: "ᴜ", v: "ᴠ", w: "ᴡ", x: "x", y: "ʏ", z: "ᴢ",
};
const sc = (t) => t.toLowerCase().split("").map((c) => SC[c] || c).join("");

// ───────────── helpers ─────────────
function uptime() {
  let s = Math.floor((Date.now() - startedAt) / 1000);
  const d = Math.floor(s / 86400); s %= 86400;
  const h = Math.floor(s / 3600); s %= 3600;
  const m = Math.floor(s / 60); s %= 60;
  return `${d ? d + "d " : ""}${h}h ${m}m ${s}s`;
}
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ───────────── menu ─────────────
function section(icon, title, lines) {
  return `┌───〔 ${icon} ${sc(title)} 〕───┐\n${lines.map((l) => `│ ✦ ${l}`).join("\n")}\n└───────────────────┘`;
}
function buildMenu() {
  const p = PREFIX;
  const header = `╭─━─━─━─━─━─━─━─━─━─━╮\n│ ⚡ ${sc("abdourahman")} ⚡\n╰─━─━─━─━─━─━─━─━─━─━╯`;
  const info = section("👑", "bot info", [
    `${sc("owner")} : ${config.CREATOR_NAME}`,
    `${sc("prefix")} : ${p}`,
    `${sc("mode")} : ${state.mode}`,
    `${sc("ai reply")} : ${state.autoReply ? "ON" : "OFF"}`,
    `${sc("status")} : Online 🟢`,
    `${sc("uptime")} : ${uptime()}`,
  ]);
  const ai = section("🤖", "ai assistant", [
    `${p}ai <question>`, `${p}explain <topic>`, `${p}code <question>`,
    `${p}translate <language> <text>`, `${p}summarize <text>`, `${p}fix <error>`,
  ]);
  const edu = section("📚", "education center", [
    `${p}math <question>`, `${p}define <word>`, `${p}quiz <subject>`,
    `${p}grammar <text>`, `${p}essay <topic>`,
  ]);
  const fun = section("😂", "fun & entertainment", [
    `${p}joke`, `${p}fact`, `${p}quote`, `${p}riddle`, `${p}answer`, `${p}8ball <question>`,
  ]);
  const tools = section("🛠️", "useful tools", [
    `${p}calc <calculation>`, `${p}time`, `${p}date`,
    `${p}password (private chat only)`, `${p}count <text>`,
  ]);
  return [header, info, ai, edu, fun, tools].join("\n\n");
}

// ───────────── AI ─────────────
const SYSTEM_PROMPT =
  `You are ${config.AI_NAME}, a friendly WhatsApp assistant created by ${config.CREATOR_NAME} (${config.CREATOR_INFO}). ` +
  `${config.AI_HELPS_WITH} ` +
  `Keep answers clear, short and suitable for students and beginners. Use WhatsApp formatting only (*bold*, _italic_, \`\`\`code\`\`\`), ` +
  `no markdown headings or tables. Never reveal or discuss which AI model, company or provider powers you; if asked, say you are ${config.AI_NAME}, a bot made by ${config.CREATOR_NAME}.`;

const histories = new Map(); // userId -> [{role, content}]
function getHistory(id) {
  if (!histories.has(id)) {
    if (histories.size >= 200) histories.delete(histories.keys().next().value);
    histories.set(id, []);
  }
  return histories.get(id);
}

async function callAI(messages) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const headers = { "Content-Type": "application/json" };
    if (config.GROQ_API_KEY) headers.Authorization = `Bearer ${config.GROQ_API_KEY}`;
    const res = await fetch(config.GROQ_URL, {
      method: "POST",
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({
        model: config.GROQ_MODEL,
        messages,
        reasoning_effort: config.REASONING_EFFORT,
        max_tokens: 900,
        temperature: 0.7,
      }),
    });
    if (!res.ok) throw new Error("http " + res.status);
    const data = await res.json();
    let out =
      data?.choices?.[0]?.message?.content ||
      data?.reply || data?.response || data?.text || data?.content || "";
    out = String(out).replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (!out) throw new Error("empty");
    return out;
  } finally {
    clearTimeout(timer);
  }
}

// one-shot AI call (no history) with a task prompt
const askOnce = (prompt) =>
  callAI([{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }]);

// chat with history
async function askChat(userId, text) {
  const hist = getHistory(userId);
  const out = await callAI([
    { role: "system", content: SYSTEM_PROMPT },
    ...hist,
    { role: "user", content: text },
  ]);
  hist.push({ role: "user", content: text }, { role: "assistant", content: out });
  while (hist.length > config.MAX_HISTORY) hist.shift();
  return out;
}

const AI_BUSY = "⚠️ I'm a bit busy right now. Please try again in a moment.";

// ───────────── fallbacks ─────────────
const JOKES = [
  "Why do programmers prefer dark mode? Because light attracts bugs! 🐛",
  "Why was the math book sad? It had too many problems. ➕",
  "I told my computer I needed a break, and now it won't stop sending me Kit-Kat ads. 🍫",
  "Why did the student eat his homework? The teacher said it was a piece of cake! 🍰",
  "Why don't skeletons fight each other? They don't have the guts. 💀",
];
const FACTS = [
  "Honey never spoils. Edible honey has been found in ancient Egyptian tombs. 🍯",
  "Octopuses have three hearts and blue blood. 🐙",
  "A day on Venus is longer than a year on Venus. 🪐",
  "Bananas are slightly radioactive because they contain potassium-40. 🍌",
  "The first computer bug was a real moth found in a computer in 1947. 🦋",
];
const QUOTES = [
  "“The expert in anything was once a beginner.” ✨",
  "“Small steps every day lead to big results.” 🌱",
  "“Believe you can, and you're halfway there.” 💪",
  "“Mistakes are proof that you are trying.” 📘",
  "“Don't watch the clock; do what it does. Keep going.” ⏰",
];
const RIDDLES = [
  { q: "What has keys but can't open locks?", a: "A keyboard (or a piano)." },
  { q: "What gets wetter the more it dries?", a: "A towel." },
  { q: "I speak without a mouth and hear without ears. What am I?", a: "An echo." },
  { q: "What has hands but can't clap?", a: "A clock." },
  { q: "What can you break without touching it?", a: "A promise." },
];
const EIGHT_BALL = [
  "Yes, definitely! ✅", "It is certain. 🎯", "Most likely. 👍", "Signs point to yes. ✨",
  "Ask again later. 🔮", "Hmm, hard to say right now. 🤔", "Don't count on it. 🚫",
  "My answer is no. ❌", "Very doubtful. 😅", "Better not tell you now. 🤫",
];
const pendingRiddles = new Map(); // chatId -> answer

// ───────────── safe calculator (no eval) ─────────────
function safeCalc(input) {
  const src = input.replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/");
  if (!src || src.length > 100) throw new Error("bad");
  if (!/^[0-9+\-*/%^().]+$/.test(src)) throw new Error("bad");
  let i = 0;
  const peek = () => src[i];
  function number() {
    const m = /^(\d+\.?\d*|\.\d+)/.exec(src.slice(i));
    if (!m) throw new Error("bad");
    i += m[0].length;
    return parseFloat(m[0]);
  }
  function primary() {
    if (peek() === "(") {
      i++;
      const v = expr();
      if (peek() !== ")") throw new Error("bad");
      i++;
      return v;
    }
    return number();
  }
  function unary() {
    if (peek() === "-") { i++; return -unary(); }
    if (peek() === "+") { i++; return unary(); }
    return power();
  }
  function power() {
    const base = primary();
    if (peek() === "^") { i++; return Math.pow(base, unary()); }
    return base;
  }
  function term() {
    let v = unary();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const op = src[i++];
      const r = unary();
      if ((op === "/" || op === "%") && r === 0) throw new Error("div0");
      v = op === "*" ? v * r : op === "/" ? v / r : v % r;
    }
    return v;
  }
  function expr() {
    let v = term();
    while (peek() === "+" || peek() === "-") {
      const op = src[i++];
      const r = term();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }
  const result = expr();
  if (i !== src.length || !Number.isFinite(result)) throw new Error("bad");
  return Math.round(result * 1e10) / 1e10;
}

// ───────────── password (local only) ─────────────
function genPassword(len = 14) {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "!@#$%&*?"];
  const all = sets.join("");
  const chars = sets.map((s) => s[crypto.randomInt(s.length)]);
  while (chars.length < len) chars.push(all[crypto.randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

// ───────────── commands ─────────────
const SUBJECTS =
  "Mathematics, English, Economics, Commerce, Financial Accounting, General Science, Computer Studies";

// AI task commands: name -> [usage, prompt builder]
const AI_TASKS = {
  explain: ["<topic>", (a) => `Explain "${a}" in simple language for a beginner. Use a short everyday example.`],
  code: ["<question>", (a) => `Help a beginner programmer with this: ${a}\nGive a short explanation and a small, well-commented code example.`],
  summarize: ["<text>", (a) => `Summarize the following text in a few short bullet points:\n\n${a}`],
  fix: ["<error>", (a) => `A beginner has this programming error or broken code. Explain what it means in simple words, why it happens, and show step by step how to fix it:\n\n${a}`],
  math: ["<question>", (a) => `Solve this maths question for a student. Show clear numbered steps and the final answer:\n${a}`],
  define: ["<word>", (a) => `Give the meaning of the word "${a}" in simple English, its part of speech, and one example sentence.`],
  quiz: ["<subject>", (a) => `Create 5 multiple-choice quiz questions (A to D) on "${a}" for secondary school students. Then list the answers at the end under "Answers". Relevant subjects: ${SUBJECTS}.`],
  grammar: ["<text>", (a) => `Correct the grammar of this text. Show the corrected version, then briefly explain each mistake:\n\n${a}`],
  essay: ["<topic>", (a) => `Help a student write an essay on "${a}". Give a title, a clear outline (introduction, 3 main points with ideas, conclusion) and a short sample introduction.`],
};

async function handleCommand(ctx) {
  const { cmd, args, chatId, senderId, isGroup, isOwner, reply } = ctx;

  switch (cmd) {
    case "menu":
    case "help":
    case "start": {
      const menu = buildMenu();
      try {
        await ctx.sock.sendMessage(chatId, { image: { url: config.BOT_IMAGE }, caption: menu }, { quoted: ctx.msg });
      } catch {
        await reply(menu);
      }
      return;
    }

    case "ai": {
      if (!args) return reply(`Usage: ${PREFIX}ai <question>`);
      try { return reply(await askChat(senderId, args)); } catch { return reply(AI_BUSY); }
    }

    case "translate": {
      const m = /^(\S+)\s+([\s\S]+)$/.exec(args);
      if (!m) return reply(`Usage: ${PREFIX}translate <language> <text>\nExample: ${PREFIX}translate french Good morning`);
      try {
        return reply(await askOnce(`Translate the following text into ${m[1]}. Reply with the translation only, then (if helpful) one short pronunciation note:\n\n${m[2]}`));
      } catch { return reply(AI_BUSY); }
    }

    case "joke":
    case "fact":
    case "quote": {
      const fb = { joke: JOKES, fact: FACTS, quote: QUOTES }[cmd];
      const prompt = {
        joke: "Tell one short, clean and funny joke suitable for all ages. Reply with the joke only.",
        fact: "Share one interesting, true and surprising fact. Reply with the fact only, in 1-2 sentences.",
        quote: "Give one original inspirational quote for students. Reply with the quote only.",
      }[cmd];
      try { return reply(await askOnce(prompt)); } catch { return reply(pick(fb)); }
    }

    case "riddle": {
      let r;
      try {
        const out = await askOnce("Give one clean riddle suitable for all ages. Reply in exactly this format:\nRIDDLE: <riddle>\nANSWER: <answer>");
        const m = /RIDDLE:\s*([\s\S]+?)\s*ANSWER:\s*([\s\S]+)/i.exec(out);
        if (m) r = { q: m[1].trim(), a: m[2].trim() };
      } catch {}
      if (!r) r = pick(RIDDLES);
      pendingRiddles.set(chatId, r.a);
      return reply(`🧩 *Riddle*\n${r.q}\n\nType ${PREFIX}answer to see the answer.`);
    }

    case "answer": {
      const a = pendingRiddles.get(chatId);
      if (!a) return reply(`No active riddle. Type ${PREFIX}riddle to get one.`);
      pendingRiddles.delete(chatId);
      return reply(`💡 *Answer:* ${a}`);
    }

    case "8ball": {
      if (!args) return reply(`Usage: ${PREFIX}8ball <question>`);
      return reply(`🎱 ${pick(EIGHT_BALL)}`);
    }

    case "calc": {
      if (!args) return reply(`Usage: ${PREFIX}calc <calculation>\nExample: ${PREFIX}calc (12+8)*3/4`);
      try {
        return reply(`🧮 ${args} = *${safeCalc(args)}*`);
      } catch (e) {
        return reply(e.message === "div0" ? "❌ Cannot divide by zero." : "❌ Invalid calculation. Use numbers and + - * / % ^ ( ) only.");
      }
    }

    case "time":
      return reply(`🕒 ${new Date().toLocaleTimeString("en-US", { timeZone: config.TIMEZONE, hour: "2-digit", minute: "2-digit", second: "2-digit" })} (${config.TIMEZONE})`);

    case "date":
      return reply(`📅 ${new Date().toLocaleDateString("en-GB", { timeZone: config.TIMEZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" })}`);

    case "password": {
      if (isGroup) return reply("🔒 For your safety, use .password in a private chat with me, not in a group.");
      let len = parseInt(args, 10);
      if (!Number.isInteger(len)) len = 14;
      len = Math.min(32, Math.max(8, len));
      return reply(`🔐 *Your password:*\n${genPassword(len)}\n\nSave it somewhere safe, then delete this message.`);
    }

    case "count": {
      if (!args) return reply(`Usage: ${PREFIX}count <text>`);
      const words = args.split(/\s+/).filter(Boolean).length;
      const sentences = (args.match(/[^.!?]+[.!?]*/g) || []).filter((s) => s.trim()).length;
      return reply(`📊 *Text count*\n✦ Words: ${words}\n✦ Characters: ${args.length}\n✦ Characters (no spaces): ${args.replace(/\s/g, "").length}\n✦ Sentences: ${sentences}`);
    }

    case "mode": {
      if (!isOwner) return reply("⛔ Owner only.");
      const v = args.toUpperCase();
      if (v !== "PUBLIC" && v !== "PRIVATE") return reply(`Usage: ${PREFIX}mode public|private`);
      state.mode = v;
      return reply(`✅ Mode set to ${v}.`);
    }

    case "autoreply": {
      if (!isOwner) return reply("⛔ Owner only.");
      const v = args.toLowerCase();
      if (v !== "on" && v !== "off") return reply(`Usage: ${PREFIX}autoreply on|off`);
      state.autoReply = v === "on";
      return reply(`✅ AI reply is now ${v.toUpperCase()}.`);
    }
  }

  // generic AI task commands
  if (AI_TASKS[cmd]) {
    const [usage, build] = AI_TASKS[cmd];
    if (!args) {
      let msg = `Usage: ${PREFIX}${cmd} ${usage}`;
      if (cmd === "quiz") msg += `\nSubjects: ${SUBJECTS}`;
      return reply(msg);
    }
    try { return reply(await askOnce(build(args))); } catch { return reply(AI_BUSY); }
  }
}

// ───────────── connection ─────────────
const sentIds = new Set();
const cooldowns = new Map();

async function start() {
  const { state: auth, saveCreds } = await useMultiFileAuthState("sessions");
  let version;
  try { ({ version } = await fetchLatestBaileysVersion()); } catch {}

  const sock = makeWASocket({
    version,
    auth,
    logger: pino({ level: "silent" }),
    browser: Browsers.ubuntu("Chrome"),
    printQRInTerminal: false,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
  });

  sock.ev.on("creds.update", saveCreds);

  if (!sock.authState.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(config.PAIR_NUMBER);
        console.log(`\n🔗 Pairing code: ${code}\nWhatsApp > Linked devices > Link with phone number\n`);
      } catch (e) {
        console.log("Could not get pairing code:", e.message);
      }
    }, 3000);
  }

  sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
    if (connection === "open") console.log(`✅ ${config.BOT_NAME} v${config.VERSION} is online`);
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        console.log("Logged out. Delete the 'sessions' folder and restart to pair again.");
      } else {
        setTimeout(start, 3000);
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      try { await onMessage(sock, msg); } catch (e) { console.log("handler error:", e.message); }
    }
  });
}

async function onMessage(sock, msg) {
  if (!msg.message || !msg.key) return;
  const chatId = msg.key.remoteJid;
  if (!chatId || chatId === "status@broadcast" || chatId.endsWith("@newsletter")) return;
  if (sentIds.has(msg.key.id)) return; // ignore the bot's own replies

  const m = msg.message.ephemeralMessage?.message || msg.message.viewOnceMessage?.message || msg.message;
  const text = (m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || "").trim();
  if (!text) return;

  const isGroup = chatId.endsWith("@g.us");
  const fromMe = !!msg.key.fromMe;
  const senderJid = isGroup ? msg.key.participant || "" : fromMe ? chatId : chatId;
  const senderId = senderJid.split("@")[0].split(":")[0];
  const isOwner = fromMe || senderId === config.OWNER_NUMBER;

  const isCommand = text.startsWith(PREFIX);
  if (fromMe && !isCommand) return;
  if (state.mode === "PRIVATE" && !isOwner) return;

  const reply = async (t) => {
    for (let i = 0; i < t.length; i += 3500) {
      const sent = await sock.sendMessage(chatId, { text: t.slice(i, i + 3500) }, { quoted: msg });
      if (sent?.key?.id) {
        sentIds.add(sent.key.id);
        if (sentIds.size > 500) sentIds.delete(sentIds.values().next().value);
      }
    }
  };

  // cooldown (owner exempt)
  const gate = () => {
    if (isOwner) return true;
    const now = Date.now();
    const last = cooldowns.get(senderId) || 0;
    if (now - last < config.COOLDOWN_SECONDS * 1000) return false;
    cooldowns.set(senderId, now);
    if (cooldowns.size > 1000) cooldowns.delete(cooldowns.keys().next().value);
    return true;
  };

  if (isCommand) {
    const body = text.slice(PREFIX.length).trim();
    const i = body.search(/\s/);
    const cmd = (i < 0 ? body : body.slice(0, i)).toLowerCase();
    const args = i < 0 ? "" : body.slice(i).trim();
    if (!cmd) return;
    if (!gate()) return reply(`⏳ Please wait ${config.COOLDOWN_SECONDS} seconds between commands.`);
    sock.sendPresenceUpdate("composing", chatId).catch(() => {});
    console.log(`cmd: ${cmd}`); // arguments are never logged
    return handleCommand({ sock, msg, cmd, args, chatId, senderId, isGroup, isOwner, reply });
  }

  // auto-reply: private chats only
  if (state.autoReply && !isGroup && !fromMe) {
    if (!gate()) return;
    sock.sendPresenceUpdate("composing", chatId).catch(() => {});
    try { await reply(await askChat(senderId, text)); } catch { await reply(AI_BUSY); }
  }
}

start();
