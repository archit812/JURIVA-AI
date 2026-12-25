// Appended to the bundled Tesseract core at build time. Each job owns an
// isolated in-memory filesystem which disappears when the worker terminates.
self.onmessage=async({data:{lang,model,png}})=>{
  try{
    const lib=await TesseractCore({TesseractProgress:()=>{}})
    lib.FS.writeFile('/'+lang+'.traineddata',new Uint8Array(model))
    lib.FS.writeFile('/input',new Uint8Array(png))
    const api=new lib.TessBaseAPI()
    if(api.Init(null,lang,1)||api.SetImageFile()||api.Recognize(null))throw Error()
    let width,height,group,text='',uncertain=0
    const regions=[]
    for(const line of api.GetTSVText(0).split('\n')){
      const fields=line.split('\t')
      const [level,,,,,,x,y,w,h,score]=fields.map(Number)
      if(level===1){width=w;height=h}
      const word=fields[11]?.trim()
      if(level!==5||!word)continue
      const id=fields.slice(1,5).join('-')
      const previous=regions.at(-1)
      if(previous){
        const gap=x/width-previous[2]-previous[4]
        text+=group!==id?'\n':gap>1.6*h/width?'\t':' '
      }
      group=id
      regions.push([text.length,word.length,x/width,y/height,w/width,h/height,Math.round(score)])
      text+=word
      if(Math.round(score)<80)uncertain++
    }
    if(!text)throw Error()
    self.postMessage({text,regions:regions.slice(0,3000),confidence:api.MeanTextConf(),uncertain,lang,engine:'Tesseract'})
  }catch{self.postMessage(null)}
}
