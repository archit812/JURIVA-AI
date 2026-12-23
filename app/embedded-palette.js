// This frame can receive a fixed colour token, never a case or custom CSS.
{
  if(new URLSearchParams(location.search).get('desk')==='1') document.documentElement.dataset.desk='1'
  const applyPalette = name => {
    if (['sapphire','jade','iris','ember'].includes(name)) document.documentElement.dataset.palette = name
  }
  applyPalette(new URLSearchParams(location.search).get('palette'))
  window.addEventListener('message', event=>{
    if (event.source===parent) applyPalette(event.data?.palette)
  })
}
