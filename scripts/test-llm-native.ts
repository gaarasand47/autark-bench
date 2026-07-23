import * as dotenv from 'dotenv';
dotenv.config();

async function test() {
  const url = "https://integrate.api.nvidia.com/v1/chat/completions";
  const body = {
    model: "meta/llama-3.3-70b-instruct",
    messages: [
      { role: "user", content: "Say hello world" }
    ],
    max_tokens: 100
  };

  const apiKey = process.env.NVIDIA_API_KEY || process.env.OPENAI_API_KEY || "";
  console.log("Using API Key:", apiKey.substring(0, 15) + "...");
  try {
    const start = Date.now();
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify(body)
    });
    console.log("Status:", res.status);
    const text = await res.text();
    console.log("Response:", text);
    console.log("Time:", Date.now() - start, "ms");
  } catch(e: any) {
    console.error("Fetch error:", e.message);
  }
}

test();
