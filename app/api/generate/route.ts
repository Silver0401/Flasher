import { NextResponse } from "next/server";
import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inputSchema = z.object({
  text: z.string().trim().min(50).max(20_000),
});

const flashcardsSchema = z.object({
  flashcards: z
    .array(
      z.object({
        front: z.string().trim().min(1).max(500),
        back: z.string().trim().min(1).max(2_000),
      }),
    )
    .min(3)
    .max(20),
});

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  console.log("API Key:", apiKey); // Log the API key to verify it's being read correctly
  if (!apiKey) {
    return NextResponse.json(
      { error: "El servidor no tiene configurada la IA." },
      { status: 500 },
    );
  }

  const body: unknown = await request.json().catch(() => null);
  const input = inputSchema.safeParse(body);
  if (!input.success) {
    return NextResponse.json(
      { error: "Envía entre 50 y 20,000 caracteres de texto." },
      { status: 400 },
    );
  }

  try {
    const openai = new OpenAI({ apiKey });
    const completion = await openai.beta.chat.completions.parse({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            "Eres un asistente que sintetiza flashcards de estudio. A partir del texto del usuario, genera entre 3 y 20 tarjetas concisas y autocontenidas, con una pregunta clara en front y una respuesta directa en back. No inventes información ausente.",
        },
        { role: "user", content: input.data.text },
      ],
      response_format: zodResponseFormat(flashcardsSchema, "flashcards"),
    });

    const message = completion.choices[0]?.message;
    if (!message || message.refusal || !message.parsed) {
      return NextResponse.json(
        { error: "La IA no pudo generar tarjetas." },
        { status: 502 },
      );
    }

    return NextResponse.json(message.parsed);
  } catch {
    return NextResponse.json(
      { error: "No fue posible generar las tarjetas. Intenta de nuevo." },
      { status: 502 },
    );
  }
}
