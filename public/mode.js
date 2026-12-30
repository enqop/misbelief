// From Livery: applies the chosen colour mode before the first paint.
try{var m=localStorage.getItem("color-mode");if(m==="light"||m==="dark"||m==="system")document.documentElement.dataset.mode=m}catch(e){}
