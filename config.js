// config.js - Abdourahman WhatsApp AI Bot
module.exports = {
  BOT_NAME: "Abdourahman",
  AI_NAME: "Abdourahman",
  CREATOR_NAME: "Emanuel Mission Center",
  CREATOR_INFO: "Abdourahman Sanni G10 Commerce",
  OWNER_NUMBER: "2207745020",
  PAIR_NUMBER: "2207745020",

  // Set GROQ_API_KEY as an environment variable on your host (recommended).
  // If your host has no env settings, paste the key between the quotes below.
  GROQ_API_KEY: process.env.GROQ_API_KEY || "",

  BOT_IMAGE:
    "https://res.cloudinary.com/dqqyvozdw/image/upload/v1794829406/lxzzqilpwcoxhypl940a.jpg",

  AI_HELPS_WITH:
    "Helping beginners learn programming: explain simply, give small examples, help fix errors step by step. Also provide friendly general assistance, educational support and useful information.",

  // Settings
  GROQ_URL: "https://fei-ai.vercel.app/api/groq",
  GROQ_MODEL: "openai/gpt-oss-20b",
  REASONING_EFFORT: "low",
  PREFIX: ".",
  MODE: "PUBLIC", // PUBLIC or PRIVATE (owner only)
  VERSION: "1.0.0",
  TIMEZONE: "Africa/Lagos",
  AUTO_REPLY: true,
  MAX_HISTORY: 6,
  COOLDOWN_SECONDS: 5,
};
