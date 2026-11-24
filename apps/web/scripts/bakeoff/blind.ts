const names = ['OpenRouter','Microsoft','Copilot','Moonshot','Kimi','Anthropic','OpenAI','Google','Claude','Gemini','GPT','Grok','DeepSeek','Mistral','Qwen','Llama','Meta','Nvidia','Nemotron','Jev','TypeSafe','Aion','Schematron','Cydonia','Baidu','Ernie','GLM','Ling','Particle'];
const family = new RegExp(`\\b(?:${names.join('|')})\\b`, 'i');
export function blindText(text: string, ids: string[]): string {
  let result = text;
  for (const id of [...ids].sort((a,b) => b.length-a.length)) result = result.split(id).join('[identity removed]');
  return result.split(/(?<=[.!?])\s+|\n/).map((sentence) => family.test(sentence) ? '[self-identification removed]' : sentence).join('\n');
}
export function unresolvedIdentity(text: string, ids: string[]): boolean {
  if (/\b(?:generated|created|powered|provided) by\b/i.test(text)) return true;
  return [...names,...ids].some((name) => {
    const chars = name.toLowerCase().replace(/[^a-z0-9]/g,'').split('');
    return new RegExp('\\b' + chars.join('[\\W_]*') + '\\b','i').test(text);
  });
}
