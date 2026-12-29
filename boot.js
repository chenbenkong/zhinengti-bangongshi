if(location.hash==='#office-window')sessionStorage.trayWindow='1'
if(localStorage.officeMode==='manage')location.replace('/manage')
else{
 await import('/welcome.js')
 const {install}=await import('/system.js')
 install(true)
 await import('/room.js')
}
