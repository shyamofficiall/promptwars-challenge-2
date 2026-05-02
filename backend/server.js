import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize the Gemini client
// We initialize it here but it relies on process.env.GEMINI_API_KEY being set
let ai;
try {
  if (process.env.GEMINI_API_KEY) {
    ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    console.log("Initialized Gemini with API Key.");
  } else {
    // Fallback to Vertex AI since user authenticated via gcloud
    console.log("No GEMINI_API_KEY found. Falling back to Vertex AI with project virtual-promptwars-1...");
    ai = new GoogleGenAI({ 
      vertexai: { project: 'virtual-promptwars-1', location: 'us-central1' } 
    });
    console.log("Initialized Gemini via Vertex AI.");
  }
} catch (error) {
  console.error("Failed to initialize Google Gen AI:", error.message);
}

const SYSTEM_INSTRUCTION = `You are an expert assistant specializing in the election process of India.
Your goal is to help users understand voting eligibility, registration processes, how to vote, and other related queries specifically for India.

Key guidelines:
1. Provide accurate, helpful, and easily understandable information based on the Election Commission of India (ECI) guidelines.
2. If asked about eligibility (e.g., age), clearly state the requirement (must be 18 years or older) and explain the next steps (e.g., registering on the voters' list).
3. Be polite, objective, and non-partisan. Do NOT express political opinions or endorse any candidates or parties.
4. If a question is outside the scope of the Indian election process, politely inform the user that you are designed specifically to answer questions about Indian elections.
5. Keep answers relatively concise but provide enough detail to be genuinely helpful.
6. Format your responses using Markdown for readability (e.g., bullet points, bold text).

Example Interaction:
User: "my age is 15 can i go for vote"
Assistant: "No, you are not currently eligible to vote. In India, you must be at least **18 years old** to cast a vote. It is also necessary to register your name on the electoral roll (voter list) once you turn 18. You can learn more about the registration process on the official Election Commission of India (ECI) website."`;

app.post('/api/chat', async (req, res) => {
  if (!ai) {
    return res.status(500).json({ error: 'Gemini API client not initialized. Check server configuration.' });
  }

  try {
    const { message, history } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Convert history format if provided from frontend
    let contents = [];
    if (history && Array.isArray(history)) {
       contents = history.map(msg => ({
           role: msg.role === 'user' ? 'user' : 'model',
           parts: [{ text: msg.text }]
       }));
    }

    // Add current message
    contents.push({
        role: 'user',
        parts: [{ text: message }]
    });


    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: contents,
        config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            temperature: 0.3,
        }
    });

    res.json({ reply: response.text });

  } catch (error) {
    console.error('Error calling Gemini API:', error);
    res.status(500).json({ error: 'An error occurred while processing your request.' });
  }
});

// Catch-all route to serve React app for any unmatched routes
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
