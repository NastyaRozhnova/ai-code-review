const API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const TIMEOUT_MS = 60000;

export async function callLLM(
    prompt,
    instructions = '',
    responseFormat = null
) {
    const apiKey = process.env.GROQ_API_KEY;
    const model = process.env.GROQ_MODEL
        || 'openai/gpt-oss-120b';

    if (!apiKey) {
        throw new Error('API-ключ не задан');
    }

    const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model,
            messages: [
                {
                    role: 'system',
                    content: instructions || 'Ты помощник по анализу кода.'
                },
                {
                    role: 'user',
                    content: prompt
                }
            ],
            temperature: 0.1,
            max_completion_tokens: 3000,
            ...(responseFormat
                ? { response_format: responseFormat }
                : {})
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS)
    });

    if (!response.ok) {
        throw new Error(`Ошибка API: ${response.status}`);
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content;

    if (!text?.trim()) {
        throw new Error('Модель вернула пустой ответ');
    }

    return text;
}
