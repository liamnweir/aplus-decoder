import express from 'express';
import dotenv from 'dotenv';
import OpenAI from 'openai';
import { decodePrompt, rewritePrompt, chatPrompt } from './prompts.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const dailyUsage = new Map();

const FREE_LIMIT = Number(process.env.FREE_DAILY_LIMIT || 5);

app.use(express.json({ limit: '2mb' }));
app.use(express.static('public'));

function getClientId(req) {
  return (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local').toString();
}

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

function getUsageRecord(clientId) {
  const today = getTodayKey();
  const existing = dailyUsage.get(clientId);
  if (!existing || existing.date !== today) {
    const fresh = { date: today, count: 0 };
    dailyUsage.set(clientId, fresh);
    return fresh;
  }
  return existing;
}

function usageSummary(req) {
  const record = getUsageRecord(getClientId(req));
  return {
    used: record.count,
    limit: FREE_LIMIT,
    remaining: Math.max(0, FREE_LIMIT - record.count),
    isPro: false
  };
}

function enforceLimit(req, res, next) {
  const record = getUsageRecord(getClientId(req));
  if (record.count >= FREE_LIMIT) {
    return res.status(402).json({
      error: `You used all ${FREE_LIMIT} free requests for today.`,
      paywall: true,
      usage: usageSummary(req)
    });
  }
  record.count += 1;
  next();
}

async function callJson(prompt) {
  const response = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
    temperature: 0.45,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: 'Return only valid JSON.' },
      { role: 'user', content: prompt }
    ]
  });

  return JSON.parse(response.choices[0].message.content);
}

async function callMarkdown(prompt) {
  const response = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
    temperature: 0.7,
    messages: [{ role: 'user', content: prompt }]
  });

  return response.choices[0].message.content;
}

app.get('/api/usage', (req, res) => {
  res.json({ usage: usageSummary(req) });
});

app.post('/api/decode', enforceLimit, async (req, res) => {
  try {
    const { assignment = '' } = req.body;
    if (!assignment.trim()) {
      return res.status(400).json({ error: 'Please paste an assignment first.' });
    }

    const data = await callJson(decodePrompt(assignment));
    res.json({ ...data, usage: usageSummary(req) });
  } catch (error) {
    res.status(error.status || 500).json({
      error: error?.message || 'Something went wrong decoding the assignment.',
      usage: usageSummary(req)
    });
  }
});

app.post('/api/rewrite', enforceLimit, async (req, res) => {
  try {
    const { assignment = '' } = req.body;
    if (!assignment.trim()) {
      return res.status(400).json({ error: 'Please paste an assignment first.' });
    }

    const data = await callJson(rewritePrompt(assignment));
    res.json({ ...data, usage: usageSummary(req) });
  } catch (error) {
    res.status(error.status || 500).json({
      error: error?.message || 'Something went wrong rewriting the assignment.',
      usage: usageSummary(req)
    });
  }
});

app.post('/api/chat', enforceLimit, async (req, res) => {
  try {
    const { message = '', assignment = '' } = req.body;
    if (!message.trim()) {
      return res.status(400).json({ error: 'Please enter a chat message.' });
    }

    const reply = await callMarkdown(chatPrompt(message, assignment));
    res.json({ reply, usage: usageSummary(req) });
  } catch (error) {
    res.status(error.status || 500).json({
      error: error?.message || 'Something went wrong in chat.',
      usage: usageSummary(req)
    });
  }
});

app.listen(port, () => {
  console.log(`A+ Decoder v5 running on http://localhost:${port}`);
});
