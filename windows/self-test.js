(async()=>{
try{
 if(!isSecureContext||typeof showDirectoryPicker!=='function')throw Error('Missing folder picker')
 const canvas=document.createElement('canvas');canvas.width=360;canvas.height=520
 let ctx=canvas.getContext('2d');ctx.fillStyle='#2784af';ctx.fillRect(0,0,360,520)
 let blob=await new Promise(r=>canvas.toBlob(r))
 await add(Array.from({length:6},(_,i)=>new File([blob],i+'.png',{type:'image/png'})))
 if(detectorError||assets.length!==6)throw Error('Detector: '+detectorError)
 $('qty').value=6;$('start').click();$('random').click();await draw()
 if(len()!==6||boxes.length!==6||art.width<200)throw Error('Layout')
 $('dpi').value=96
 let b=await jpg(0),pic=await createImageBitmap(b)
 if(pic.width!==2304||pic.height!==1152||pdf([b]).size<=b.size)throw Error('Print')
 let f=project();await load(f)
 $('collage').click();await draw()
 if(!s.mode||assets.length!==6)throw Error('Restore')
 $('preferences').click();$('language').value='en';$('okPrefs').click()
 $('export').click()
 if(!$('choices').textContent.includes('Output range'))throw Error('Language')
 chrome.webview.postMessage('PASS')
}catch(e){chrome.webview.postMessage(String(e.stack||e))}
})()
