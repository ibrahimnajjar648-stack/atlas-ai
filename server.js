const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const fs = require("fs/promises");
const path = require("path");
const Groq = require("groq-sdk");

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

const CHAT_FILE = path.join(__dirname, "chats.json");
let pendingWrite = Promise.resolve();

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

async function readChatHistory() {
  try {
    const data = await fs.readFile(CHAT_FILE, "utf-8");
    return JSON.parse(data);
  } catch (err) {
    if (err.code === "ENOENT") {
      return [];
    }
    throw err;
  }
}

function writeChatHistory(history) {
  pendingWrite = pendingWrite.catch(() => {}).then(() =>
    fs.writeFile(CHAT_FILE, JSON.stringify(history, null, 2), "utf-8")
  );
  return pendingWrite;
}

app.get("/api/history", async (req, res) => {
  try {
    const history = await readChatHistory();
    res.json(history);
  } catch (err) {
    console.error("Failed to read chat history:", err);
    res.status(500).json({ error: "Failed to read chat history" });
  }
});

app.post("/chat", async (req, res) => {
  try {
    const { message } = req.body;
    if (!message || typeof message !== "string") {
      return res.status(400).json({ error: "Invalid message" });
    }

    const cleanMessage = message.trim();
    if (!cleanMessage) {
      return res.status(400).json({ error: "Message cannot be empty" });
    }

    const result = await groq.chat.completions.create({
      model: "llama-3.1-8b-instant",
      messages: [{ role: "user", content: cleanMessage }]
    });

    const reply = result?.choices?.[0]?.message?.content || "";

    const history = await readChatHistory();
    history.push({
      role: "user",
      content: cleanMessage,
      createdAt: new Date().toISOString()
    });
    history.push({
      role: "assistant",
      content: reply,
      createdAt: new Date().toISOString()
    });

    await writeChatHistory(history);

    res.json({ reply });
  } catch (err) {
    console.error("Chat error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

app.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});