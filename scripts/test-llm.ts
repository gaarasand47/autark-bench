import { OpenAI } from 'openai';
import * as dotenv from 'dotenv';
dotenv.config();

async function test() {
  const client = new OpenAI({
    apiKey: process.env.NVIDIA_API_KEY || process.env.OPENAI_API_KEY,
    baseURL: 'https://integrate.api.nvidia.com/v1/',
    timeout: 10000
  });

  console.log("Sending request to Nvidia NIM...");
  try {
    const start = Date.now();
    const response = await client.chat.completions.create({
      model: 'meta/llama-3.3-70b-instruct',
      messages: [
        { role: 'user', content: 'Say hello world' }
      ],
      max_tokens: 100
    });
    console.log("Response took:", Date.now() - start, "ms");
    console.log(response.choices[0].message.content);
  } catch (e: any) {
    console.error("Error:", e.message);
  }
}

test();
