export async function createReview(
    { owner, repo, pullNumber, token },
    payload
) {
    const url = `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}/reviews`;

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Accept': 'application/vnd.github+json',
                'Authorization': `Bearer ${token}`,
                'X-GitHub-Api-Version': '2022-11-28',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const text = await response.text();

        return {
            ok: response.ok,
            status: response.status,
            body: text
        };
    } catch (error) {
        return {
            ok: false,
            status: 0,
            body: error.message
        };
    }
}
