(()=>{
  'use strict';
  const dialog=document.querySelector('#demo-dialog');
  if(!dialog||typeof dialog.showModal!=='function'||typeof fetch!=='function')return;
  const form=document.querySelector('#demo-form');
  const feedback=document.querySelector('#demo-feedback');
  const retry=document.querySelector('#demo-retry');
  const fallback=document.querySelector('#demo-fallback');
  const done=document.querySelector('#demo-done');
  const submit=form.querySelector('button[type="submit"]');
  const token=form.elements.namedItem('token');
  let opener=null,loading=false,sending=false,completed=false,sequence=0;
  function showMessage(message,state=''){
    feedback.textContent=message;
    feedback.dataset.state=state;
    feedback.setAttribute('role',state==='error'?'alert':'status');
  }
  async function loadToken(){
    if(loading||sending||completed)return;
    const seq=++sequence;
    loading=true;submit.disabled=true;retry.hidden=true;fallback.hidden=true;
    showMessage('Préparation du formulaire…');
    try{
      const response=await fetch('/demonstration.php?format=json',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});
      const result=await response.json();
      if(seq!==sequence||!dialog.open)return;
      if(!response.ok||!result.ok||typeof result.token!=='string')throw new Error('Formulaire indisponible');
      token.value=result.token;submit.disabled=false;showMessage('');
    }catch(error){
      if(seq!==sequence||!dialog.open)return;
      showMessage('Le formulaire n’a pas pu être préparé. Réessayez ou ouvrez la page dédiée.','error');
      retry.hidden=false;fallback.hidden=false;
    }finally{if(seq===sequence)loading=false;}
  }
  document.querySelectorAll('[data-demo-open]').forEach(link=>{
    link.addEventListener('click',event=>{
      if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
      try{dialog.showModal();}catch{return;}
      event.preventDefault();opener=link;
      if(completed){form.reset();token.value='';completed=false;}
      form.hidden=false;done.hidden=true;
      form.elements.namedItem('interest').value=link.dataset.demoInterest==='pilot'?'pilot':'demo';
      form.elements.namedItem('name').focus({preventScroll:true});
      if(!token.value)void loadToken();
      else{submit.disabled=false;showMessage('');}
    });
  });
  dialog.querySelectorAll('[data-demo-close]').forEach(button=>button.addEventListener('click',()=>{if(!sending)dialog.close();}));
  dialog.addEventListener('cancel',event=>{if(sending)event.preventDefault();});
  dialog.addEventListener('close',()=>{
    sequence++;loading=false;
    if(opener&&opener.isConnected)opener.focus({preventScroll:true});
  });
  retry.addEventListener('click',()=>void loadToken());
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(sending||loading||!token.value||!form.reportValidity())return;
    sending=true;submit.disabled=true;retry.hidden=true;fallback.hidden=true;
    dialog.querySelectorAll('[data-demo-close]').forEach(b=>b.disabled=true);
    showMessage('Envoi de votre demande…');
    try{
      const data=new URLSearchParams(new FormData(form));
      const response=await fetch('/demonstration.php?format=json',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},body:data});
      const result=await response.json();
      if(response.ok&&result.ok&&result.receipt){
        completed=true;form.hidden=true;done.hidden=false;token.value='';
        showMessage('Merci ! Votre demande a bien été transmise. Nous vous recontacterons par e-mail pour convenir d’une démonstration.','success');
        done.focus();
      }else{
        showMessage(result.message||'La demande n’a pas pu être transmise. Réessayez dans quelques instants.','error');
        if(result.refreshToken){token.value='';retry.hidden=false;fallback.hidden=false;}
      }
    }catch{
      showMessage('La réponse du serveur n’a pas pu être vérifiée. Vous pouvez réessayer : une demande déjà transmise ne sera pas envoyée une seconde fois.','error');
    }finally{
      sending=false;
      submit.disabled=!token.value||completed;
      dialog.querySelectorAll('[data-demo-close]').forEach(b=>b.disabled=false);
    }
  });
})();