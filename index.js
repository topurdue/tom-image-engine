const APP_ORIGIN = "https:///**
 * Tom Image Engine — Cloudflare Worker
 * Uses the FLUX 3.1 Image model through the Cloudflare AI binding.
 * POST /generate with JSON: { "prompt": "...", "style": "realistic" }
 */

const MODEL = "black-forest-labs/flux-3.1-image";

function corsHeaders(origin = "*") {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function json(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "*";
    const headers = corsHeaders(origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return json({
        name: "Tom Image Engine",
        status: "online",
        endpoint: "POST /generate",
        model: MODEL,
      }, 200, origin);
    }

    if (request.method !== "POST" || url.pathname !== "/generate") {
      return json({ error: "Not found. Use POST /generate." }, 404, origin);
    }

    if (!env.AI || typeof env.AI.run !== "function") {
      return json({ error: "Cloudflare AI binding is missing. Add a binding named AI." }, 500, origin);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Request body must be valid JSON." }, 400, origin);
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) return json({ error: "Please enter an image prompt." }, 400, origin);
    if (prompt.length > 2000) return json({ error: "Prompt is too long (maximum 2,000 characters)." }, 400, origin);

    const styles = {
      realistic: "Photorealistic, natural lighting, highly detailed. ",
      cartoon: "Polished colorful cartoon illustration. ",
      vintage: "Authentic 1950s vintage illustration and print-poster aesthetic. ",
    };
    const style = styles[body.style] || "";
    const fullPrompt = style + prompt;

    try {
      const result = await env.AI.run(MODEL, {
        prompt: fullPrompt,
        aspect_ratio: ["1:1", "3:2", "2:3", "16:9", "9:16"].includes(body.aspect_ratio)
          ? body.aspect_ratio
          : "1:1",
        resolution: ["1k", "2k"].includes(body.resolution) ? body.resolution : "1k",
      });

      // Some model responses contain an image URL; others may return image bytes/base64.
      const candidate = result?.result?.image || result?.image || result?.image_url || result?.url;
      const imageUrl = typeof candidate === "string" && /^https:\/\//i.test(candidate) ? candidate : null;
      if (typeof imageUrl === "string" && /^https:\/\//i.test(imageUrl)) {
        const imageResponse = await fetch(imageUrl);
        if (!imageResponse.ok) throw new Error("The model returned an image URL that could not be retrieved.");
        const contentType = imageResponse.headers.get("Content-Type") || "image/jpeg";
        return new Response(imageResponse.body, {
          status: 200,
          headers: {
            ...headers,
            "Content-Type": contentType,
            "Cache-Control": "no-store",
            "Content-Disposition": "inline; filename=tom-image.jpg",
          },
        });
      }

      const base64 = typeof candidate === "string" && !/^https:\/\//i.test(candidate) ? candidate : null;
      if (typeof base64 === "string") {
        const clean = base64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
        const binary = atob(clean);
        const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
        return new Response(bytes, {
          status: 200,
          headers: {
            ...headers,
            "Content-Type": "image/jpeg",
            "Cache-Control": "no-store",
            "Content-Disposition": "inline; filename=tom-image.jpg",
          },
        });
      }

      return json({ error: "The model response did not contain a recognized image. Check the model response format." }, 502, origin);
    } catch (error) {
      return json({ error: error?.message || "Image generation failed." }, 502, origin);
    }
  },
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Access-Control-Allow-Origin": APP_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

export default {
  async fetch(request, env) {
    if ((request.headers.get("Origin") || "") !== APP_ORIGIN) {
      return new Response("Forbidden", { status: 403 });
    }
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": APP_ORIGIN,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Vary": "Origin"
        }
      });
    }
    if (request.method !== "POST") return jsonResponse({error:"Use POST."},405);
    if (!env.OPENAI_API_KEY) return jsonResponse({error:"API key not configured."},500);

    try {
      const body = await request.json();
      const prompt = String(body.prompt || "").trim();
      const style = String(body.style || "Realistic");
      if (!prompt || prompt.length > 3000) {
        return jsonResponse({error:"Enter a prompt up to 3000 characters."},400);
      }

      const styles = {
        "Realistic": "Photorealistic, natural lighting, realistic materials and details. ",
        "Cartoon": "Colorful polished cartoon illustration, expressive shapes and clean linework. ",
        "1950s vintage": "Authentic 1950s vintage illustration, mid-century colors, print texture and period design. "
      };

      const response = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "gpt-image-2.5-flare",
          prompt: (styles[style] || styles["Realistic"]) + prompt,
          n: 1,
          size: "1024x1024",
          quality: "low",
          output_format: "jpeg"
        })
      });

      if (!response.ok) {
        return jsonResponse({
          error:"Image service request failed.",
          providerStatus:response.status
        },502);
      }
      const data = await response.json();
      const image = data?.data?.[0]?.b64_json;
      if (!image) return jsonResponse({error:"No image was returned."},502);
      return jsonResponse({image,format:"jpeg"});
    } catch {
      return jsonResponse({error:"The request could not be processed."},400);
    }
  }
};
