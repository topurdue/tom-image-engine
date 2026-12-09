const APP_ORIGIN = "https://topurdue.github.io";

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
