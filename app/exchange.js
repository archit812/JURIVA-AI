// Shared between Juriva and the standalone offline client page.
export function encode(bytes){
  let text=''
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(text)
}
export const decode=text=>Uint8Array.from(atob(text),ch=>ch.charCodeAt(0))
const utf8=new TextEncoder()
async function keyFor(key){
  const bytes=decode(key)
  if(bytes.length!==32)throw Error('Invalid key.')
  return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt'])
}
const params=(iv,context)=>({name:'AES-GCM',iv,additionalData:utf8.encode('juriva-1/'+context)})
export async function seal(key,context,value){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const bytes=await crypto.subtle.encrypt(params(iv,context),await keyFor(key),utf8.encode(JSON.stringify(value)))
  return encode(iv)+encode(new Uint8Array(bytes))
}
export async function unseal(key,context,data){
  try{
    const bytes=await crypto.subtle.decrypt(params(decode(data.slice(0,16)),context),await keyFor(key),decode(data.slice(16)))
    return JSON.parse(new TextDecoder().decode(bytes))
  }catch{throw Error('Cannot unlock this file. Check the key and request.')}
}
export async function attachment(file){
  if(!file)return null
  if(!file.size||file.size>5*1024*1024||!/\.(pdf|png|jpe?g|txt)$/i.test(file.name))throw Error('Choose a PDF, text, PNG or JPEG up to 5 MB.')
  return {name:file.name,data:encode(new Uint8Array(await file.arrayBuffer()))}
}
