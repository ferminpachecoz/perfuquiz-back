// src/index.js
import express from "express"
import cors from "cors"
import "dotenv/config"
import { validatePayload, buildPerfilTecnico } from "./diagnosticoLogic.js"
import { openai } from "./openaiClient.js"

const app = express()
const PORT = process.env.PORT || 4000

// Middlewares
/* app.use(
  cors({
    origin: [
      "http://localhost:3000",
      "http://localhost:3001",
      "https://perfuquiz-front-end.vercel.app/",
    ],
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
) */
app.use(cors())
app.use(express.json())

// Endpoint de prueba
app.get("/", (req, res) => {
  res.json({ message: "Perfuquiz backend funcionando" })
})

// Endpoint principal: diagnóstico
app.post("/api/diagnostico", async (req, res) => {
  const validation = validatePayload(req.body)

  if (!validation.ok) {
    return res.status(400).json({
      success: false,
      error: validation.error,
    })
  }

  try {
    // 1) Lógica determinista: perfil técnico + prioridades
    const { perfilTecnico, prioridades } = buildPerfilTecnico(req.body)

    const model = process.env.OPENAI_MODEL || "gpt-4.1-mini"

    // 2) Llamada a OpenAI usando chat.completions en modo JSON
    const completion = await openai.chat.completions.create({
      model,
      response_format: { type: "json_object" }, // 👈 modo JSON estable

      messages: [
        {
          role: "system",
          content:
            "Eres el motor de DIAGNÓSTICO CAPILAR de Perfuchic, una tienda online de productos para el cabello.\n\nNO recomiendes marcas ni productos específicos todavía. Tu tarea es SOLO explicar de forma clara:\n- Qué tipo de cabello tiene la persona.\n- Cuáles son sus principales problemas y prioridades de tratamiento.\n- Qué tipo de ingredientes o activos son recomendables en términos generales (sin mencionar marcas).\n\nSiempre recibirás un objeto JSON con:\n- perfilTecnico: contiene patrón, grosor, densidad, porosidad, cueroCabelludo y estadoCabello.\n- prioridades: una lista de strings que indican qué problemas tratar primero.\n\nDebes responder SIEMPRE en formato JSON válido, sin texto fuera del JSON, con esta forma EXACTA:\n\n{\n  \"resumen_tipo_cabello\": \"string breve\",\n  \"descripcion_detallada\": \"2 a 4 párrafos explicando el diagnóstico en lenguaje cercano pero profesional\",\n  \"problemas_principales\": [\"string\", \"string\", ...],\n  \"ingredientes_recomendados\": {\n    \"limpieza\": [\"string\", ...],\n    \"hidratacion\": [\"string\", ...],\n    \"nutricion_y_reparacion\": [\"string\", ...],\n    \"proteccion\": [\"string\", ...]\n  },\n  \"texto_para_usuario\": {\n    \"titulo\": \"frase corta amigable\",\n    \"parrafo_1\": \"texto\",\n    \"parrafo_2\": \"texto opcional\",\n    \"parrafo_3\": \"texto opcional\"\n  }\n}\n\nHabla en español rioplatense neutro. No uses tecnicismos innecesarios.",
        },
        {
          role: "user",
          content: JSON.stringify({
            perfilTecnico,
            prioridades,
          }),
        },
      ],
    })

    // 3) Extraer y parsear el JSON devuelto por el modelo
    const message = completion.choices[0]?.message
    const content = message?.content

    if (!content) {
      throw new Error("La respuesta de OpenAI no tiene contenido")
    }

    let diagnosticoIA
    try {
      diagnosticoIA = JSON.parse(content)
    } catch (e) {
      console.error("Respuesta de OpenAI no es JSON válido:", content)
      throw new Error("La respuesta de OpenAI no es JSON válido")
    }

    // 4) Armar la respuesta final para el front
    const responsePayload = {
      success: true,
      message: "Diagnóstico generado correctamente",
      data: {
        perfilTecnico,
        prioridades,
        diagnosticoIA,
      },
    }

    return res.status(200).json(responsePayload)
  } catch (error) {
    console.error("Error generando diagnóstico:", error)
    return res.status(500).json({
      success: false,
      error: "Error interno generando el diagnóstico",
    })
  }
})

// Iniciar servidor
app.listen(PORT, () => {
  console.log(`Perfuquiz backend escuchando en http://localhost:${PORT}`)
})
