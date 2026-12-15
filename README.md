# Bambú: chino e inglés cada día

App web estática (HTML, CSS y JavaScript sin compilar) para estudiar chino (HSK 3.0, niveles 1 a 6) e inglés (vocabulario académico NAWL, B2 alto y C1, meta TOEFL iBT).

## Qué trae
- **Hoy**: anillo con tus 5 metas del día, palabra del día, tus dos ritmos (chino e inglés), la semana y el método.
- **Aprender**: las palabras nuevas del Día con audio, orden de trazos y número de trazos, tu propio truco de memoria, tu oración (corregida por IA), enlaces a YouGlish (la palabra en videos reales) y a un diccionario. Si tu lista dice "buscar en Pleco", puedes escribir el significado y se usa en toda la app.
- **Repasar**: repetición espaciada (estilo Anki/SM-2) con recuerdo activo: leer, escribir pinyin con tonos, escuchar y elegir, escribir caracteres de memoria y, en inglés, producir la palabra. Barra de sesión, deshacer (tecla Z) y atajos.
- **Practicar**: Trazos (animación, con guía y de memoria), Tonos (escucha y elige el tono de cada sílaba, con tu precisión por tono), Pronunciar (micrófono) y Parejas (une palabra y significado contra reloj).
- **Tutor IA** y **Exámenes**: historias, conversación, quiz y tareas al estilo HSK 3.0, TOEFL iBT 2026 e IELTS Academic, con fuentes oficiales.
- **Progreso**: racha, mejor racha, palabras bien fijadas, aciertos de 30 días, mapa de actividad de 20 semanas y repasos de los próximos 7 días.
- **Buscar** (tecla /): busca en todas tus listas por caracteres, pinyin sin tonos, palabra o significado, y agrega al repaso.
- Tema claro u oscuro, diseño para computadora y celular, exportar tu mazo a Anki, y se puede instalar como app (funciona sin internet salvo la IA en la nube).

El progreso y las claves de IA se guardan solo en el navegador de cada persona (localStorage). No hay servidor ni base de datos.

## Probarla en tu computadora
El micrófono necesita `localhost` o `https`, así que no abras el archivo con doble clic; sírvelo:

```
cd ritmo-app
npx serve .
```
Luego abre http://localhost:3000 en Chrome o Edge.

## IA gratis
En la app: Ajustes (⚙) → IA gratis.

**Groq** (recomendado, gratis y rápido): crea una cuenta en https://console.groq.com, ve a API Keys, crea una clave y pégala. Modelo por defecto: `llama-3.3-70b-versatile`.

**Google Gemini**: crea una clave en https://aistudio.google.com (Get API key). Modelo por defecto: `gemini-2.5-flash`.

**Ollama (local, sin internet, solo en tu PC)**:
1. Instala Ollama desde https://ollama.com.
2. Descarga un modelo bueno en chino: `ollama pull qwen2.5:7b`.
3. Permite que el navegador lo use. En Windows (PowerShell): `setx OLLAMA_ORIGINS "*"` y reinicia Ollama. En macOS: `launchctl setenv OLLAMA_ORIGINS "*"` y reinicia Ollama. En Linux: `OLLAMA_ORIGINS="*" ollama serve`.
4. En la app elige Ollama con la dirección `http://localhost:11434`.

## Publicarla en internet (gratis)
Es una carpeta estática: sirve en Vercel, Netlify, GitHub Pages o un Static Site de Render, sin build.
- Vercel: `npx vercel` dentro de la carpeta.
- GitHub Pages: sube la carpeta a un repositorio y activa Pages en la rama principal.
Cada persona usa su propia clave de IA; no pongas una clave tuya en el código.

## Créditos y licencias
- Vocabulario HSK 3.0 (lista oficial de noviembre de 2025); pinyin y significados de CC-CEDICT (CC BY-SA 4.0). Unas 150 palabras dicen "buscar en Pleco".
- Datos de trazos: hanzi-writer-data / Make Me a Hanzi (Arphic Public License). Librería hanzi-writer (MIT).
- Vocabulario académico de inglés: New Academic Word List (NAWL 1.2) de Browne, Culligan y Phillips, licencia CC BY-SA 4.0 (newgeneralservicelist.com). Significados en español añadidos para Bambú, bajo la misma licencia.
- Listas de inglés B2 alto y C1: apuntes propios.
- Ejemplos en chino: 9.931 oraciones graduadas HSK 3.0 con pinyin, traducción al inglés, gramática y audio (hsk-sentences-audio, CC BY-SA 4.0). El audio se reproduce desde su repositorio; sin conexión usa la voz del dispositivo.
- Voz natural: palabras chinas con grabaciones de hablantes nativos (Audio-CMN, CC BY-SA 4.0), palabras inglesas con el audio de Free Dictionary API, y con tu clave gratis de Gemini, frases con voz de IA (gemini-2.5-flash-preview-tts). Si nada de eso responde, usa la mejor voz del dispositivo.
- Corrección de pronunciación: con clave de Gemini, la IA escucha tu grabación y revisa cada sílaba y tono; con clave de Groq, Whisper transcribe lo que dijiste; sin clave, usa el reconocimiento del navegador.

## Agregar palabras desde una frase
- Botón **Agregar palabra** (barra lateral, botón rojo + arriba en el móvil, Hoy, Aprender y Mis palabras).
- Pegas la frase donde encontraste la palabra, tocas las que no sabes (dos seguidas se guardan juntas) y Bambú llena pinyin y significado con el diccionario CC-CEDICT incluido (chino) o con tus listas (inglés). Con Groq, Gemini u Ollama configurado, “Completar con IA” da el significado en contexto y la traducción de la frase.
- Cada palabra queda en Repasar con su frase: la ves resaltada, y en algunos repasos la frase aparece con un hueco para completar.
- **Mis palabras** muestra todo lo que guardaste, con su frase, para buscar, escuchar, editar o borrar.

Créditos de datos: grabaciones de Audio-CMN (CC BY-SA 4.0, Yue Tan, Chen Wang, Hugo Lopez, github.com/hugolpz/audio-cmn), oraciones de ejemplo HSK 3.0 de hsk-sentences-audio (CC BY-SA 4.0, github.com/no7z/hsk-sentences-audio), NAWL (CC BY-SA 4.0, Browne, Culligan y Phillips), CC-CEDICT (CC BY-SA 4.0, MDBG) y hanzi-writer-data (Make Me a Hanzi, LGPL).

## Sincronizar entre aparatos (opcional, Firebase)

1. Crea un proyecto en Firebase, agrega una app web y copia su configuración en `firebase-config.js` (`window.BAMBU_FB = { apiKey, authDomain, projectId, appId }`).
2. Authentication → Sign-in method → activa Google. En Settings → Authorized domains agrega el dominio donde publicas Bambú.
3. Firestore Database → crea la base y publica estas reglas:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

Cada usuario guarda su progreso en `users/{uid}`; solo él puede leerlo. Si `BAMBU_FB` es `null`, Bambú funciona sin cuentas.
