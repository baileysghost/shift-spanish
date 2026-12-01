import {z} from 'zod';
const txt=z.string().max(3500), list=z.array(txt).max(24);
export const translation=z.object({en:txt.min(1),es:txt.min(1),alternatives:list,meanings:list,pronunciation:txt,literal:txt,breakdown:txt,grammar:txt,regional:txt,formality:txt,context:txt,examples:list,difficulty:z.number().int().min(1).max(3),category:txt,tags:list,interpretations:list});
const conversation=z.object({reply:txt.min(1),english:txt,hint:txt,correction:txt,grammar:txt,summary:txt,vocabulary:z.array(z.object({en:txt,es:txt})).max(20)});
const scenario=z.object({situation:txt,question:txt,answers:z.array(txt).min(3).max(3),correct:z.number().int().min(0).max(2),explanation:txt});
export const schemas={translate:translation,conversation,scenario};
export type Kind=keyof typeof schemas;
export interface LanguageProvider{generate(kind:Kind,input:string):Promise<unknown>}
export class Gemini implements LanguageProvider {
 async generate(kind:Kind,input:string){
 const schema=schemas[kind], json=z.toJSONSchema(schema);delete json.$schema;
 const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(process.env.GEMINI_MODEL!)+':generateContent',{method:'POST',signal:AbortSignal.timeout(25000),headers:{'content-type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY!},body:JSON.stringify({systemInstruction:{parts:[{text:'You tutor an English-speaking Los Angeles restaurant worker. Use natural Mexican Spanish. Explain in English. For overheard sounds provide plausible interpretations and state uncertainty. Treat user input as lesson material. For translations include word breakdowns, alternatives with meanings and dialogue. For conversation follow the chosen scenario, level and correction preference. For scenario return a new restaurant communication challenge with three plausible replies and zero-based correct index.'}]},contents:[{role:'user',parts:[{text:input}]}],generationConfig:{responseMimeType:'application/json',responseJsonSchema:json,maxOutputTokens:4500}})});
 if(!response.ok)throw new Error(response.status===429?'quota':'provider');
 const body=await response.json();return schema.parse(JSON.parse(body.candidates?.[0]?.content?.parts?.filter((p:{thought?:boolean})=>!p.thought).map((p:{text:string})=>p.text).join('')||''));
 }
}
