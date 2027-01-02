"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const apiRoot = "https://api.github.com";
  let session = null, catalog = null, head = null, editId = null, photos = [], busy = false, dirty = false;
  const controls = ["new-project","logout","cancel","publish","delete-project","files"];
  const maxPhotos = 12;
  const setMessage = (id,msg,error=false) => {
    const e = $(id); e.textContent = msg; e.classList.toggle("error",error);
    if (id === "notice") e.hidden = !msg;
  };
  function setBusy(flag) {
    busy = flag;
    controls.forEach(id => $(id).disabled = flag);
    $("login-form").querySelector("button").disabled = flag;
    $("project-form").querySelectorAll("input,textarea,select,button").forEach(el => el.disabled = flag);
    $("project-list").querySelectorAll("button").forEach(el => el.disabled = flag);
  }
  function base64(bytes) {
    let str = "";
    for (let i=0;i<bytes.length;i+=8192) str += String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(str);
  }
  function decode(content) {return new TextDecoder().decode(Uint8Array.from(atob(content.replace(/\s/g,"")),c=>c.charCodeAt(0)));}
  async function api(path, method="GET", body) {
    if (!session) throw new Error("Debes iniciar sesión.");
    const r = await fetch(apiRoot + path, {
      method, headers: {"Accept":"application/vnd.github+json","Authorization":"Bearer "+session.token,"X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"},
      body:body === undefined ? undefined : JSON.stringify(body), redirect:"error", cache:"no-store", credentials:"omit"
    });
    if (!r.ok) {
      const err = new Error(r.status === 401 ? "La clave es inválida o venció." : r.status === 403 ? "GitHub rechazó el acceso. Verifica el permiso Contents: Read and write y la aprobación del token." : r.status === 404 ? "GitHub no encontró el repositorio, la rama o proyectos.json. Revisa la configuración y los archivos." : r.status === 409 || r.status === 422 ? "GitHub no aceptó el cambio. Verifica los permisos de la rama y si hubo modificaciones recientes." : "Error de GitHub ("+r.status+").");
      err.status = r.status; throw err;
    }
    return r.json();
  }
  const repoPath = () => "/repos/"+encodeURIComponent(session.owner)+"/"+encodeURIComponent(session.repo);
  const refPath = () => repoPath()+"/git/ref/heads/"+session.branch.split("/").map(encodeURIComponent).join("/");
  const reference = () => api(refPath());
  const photoURL = path => "https://raw.githubusercontent.com/"+[session.owner,session.repo,head].map(encodeURIComponent).join("/")+"/"+path;
  async function readCatalog() {
    const ref = await reference();
    const current = ref.object.sha;
    const f = await api(repoPath()+"/contents/proyectos.json?ref="+encodeURIComponent(current));
    const data = Catalog.validate(JSON.parse(decode(f.content)));
    head = current; catalog = data;
  }
  function element(tag,text,cls) {
    const n=document.createElement(tag);
    if(text!==undefined)n.textContent=text;
    if(cls)n.className=cls;
    return n;
  }
  function clearPhotos() {
    for (const p of photos) if (p.url) URL.revokeObjectURL(p.url);
    photos = [];
  }
  function list() {
    const root=$("project-list"); root.replaceChildren();
    if (!catalog.projects.length) root.append(element("p","Todavía no hay trabajos publicados. Presiona «Nuevo trabajo» para comenzar.","empty"));
    for (const p of catalog.projects) {
      const row=element("div",undefined,"project-row");
      const img=element("img"); img.src=photoURL(p.photos[0]); img.alt="";
      const info=element("div"); info.append(element("strong",p.title),element("small",Catalog.categories[p.category]+" · "+p.photos.length+" fotos"));
      const b=element("button","Editar","secondary"); b.type="button"; b.onclick=()=>openEditor(p);
      row.append(img,info,b); root.append(row);
    }
  }
  function leaveEditor(ask=true) {
    if (ask && dirty && !confirm("¿Descartar los cambios que aún no has publicado?")) return false;
    clearPhotos(); $("editor").hidden=true; dirty=false; editId=null; return true;
  }
  function openEditor(p=null) {
    if (busy || !leaveEditor()) return;
    editId=p?.id || null;
    $("editor-title").textContent=p?"Editar trabajo":"Nuevo trabajo";
    $("title").value=p?.title||""; $("category").value=p?.category||"estructuras"; $("description").value=p?.description||"";
    $("delete-project").hidden=!p;
    photos=(p?.photos||[]).map(path=>({path}));
    $("files").value="";
    setMessage("edit-status","");
    $("editor").hidden=false;
    preview(); dirty=false; $("editor").scrollIntoView({block:"start",behavior:"smooth"});
  }
  function preview() {
    const root=$("previews"); root.replaceChildren();
    photos.forEach((p,i)=>{
      const card=element("div",undefined,"preview"), img=element("img");
      img.src=p.url||photoURL(p.path); img.alt="Foto "+(i+1);
      card.append(img);
      if (i===0) card.append(element("div","Portada","cover-label"));
      else {
        const cover=element("button","Usar de portada","secondary"); cover.type="button";
        cover.onclick=()=>{photos.unshift(...photos.splice(i,1));dirty=true;preview()}; card.append(cover);
      }
      const del=element("button","Quitar","danger");del.type="button";
      del.onclick=()=>{const [removed]=photos.splice(i,1);if(removed.url)URL.revokeObjectURL(removed.url);dirty=true;preview()};
      card.append(del); root.append(card);
    });
  }
  async function compress(file) {
    if (file.size>35*1024*1024) throw new Error("La foto supera 35 MB: "+file.name);
    const url=URL.createObjectURL(file);
    try {
      const img=new Image(); img.src=url; await img.decode();
      const scale=Math.min(1,1400/Math.max(img.naturalWidth,img.naturalHeight));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.82));
      if (!blob) throw new Error("No se pudo procesar la imagen.");
      const id=crypto.randomUUID();
      return {path:"images/trabajo-"+id+".jpg",blob,url:URL.createObjectURL(blob)};
    } catch(e) {throw new Error("No se pudo abrir "+file.name+". Prueba una foto JPG o PNG.");}
    finally {URL.revokeObjectURL(url);}
  }
  async function publish(next, newPhotos, message) {
    const ref=await reference();
    if(ref.object.sha!==head) throw new Error("El repositorio cambió desde que ingresaste. Conserva tus datos y vuelve a iniciar sesión antes de publicar, para evitar sobrescribir cambios.");
    const parent=await api(repoPath()+"/git/commits/"+head);
    const tree=[];
    for(let i=0;i<newPhotos.length;i++){
      setMessage("edit-status","Subiendo foto "+(i+1)+" de "+newPhotos.length+"…");
      const p=newPhotos[i];
      const blob=await api(repoPath()+"/git/blobs","POST",{content:base64(new Uint8Array(await p.blob.arrayBuffer())),encoding:"base64"});
      tree.push({path:p.path,mode:"100644",type:"blob",sha:blob.sha});
    }
    tree.push({path:"proyectos.json",mode:"100644",type:"blob",content:JSON.stringify(next,null,2)+"\n"});
    setMessage("edit-status","Guardando cambios en GitHub…");
    const t=await api(repoPath()+"/git/trees","POST",{base_tree:parent.tree.sha,tree});
    const c=await api(repoPath()+"/git/commits","POST",{message,tree:t.sha,parents:[head]});
    await api(repoPath()+"/git/refs/heads/"+session.branch.split("/").map(encodeURIComponent).join("/"),"PATCH",{sha:c.sha,force:false});
    catalog=next; head=c.sha;
  }
  function finish(message){
    leaveEditor(false);list();setMessage("notice",message+" Cambios guardados en GitHub. Pages puede tardar unos minutos en actualizar la galería.");
  }
  $("login-form").addEventListener("submit",async e=>{
    e.preventDefault();if(busy)return;
    const owner=$("owner").value.trim(),repo=$("repo").value.trim(),branch=$("branch").value.trim(),token=$("token").value.trim();
    if(!/^[A-Za-z0-9-]+$/.test(owner)||!/^[A-Za-z0-9_.-]+$/.test(repo)||!branch||!token.startsWith("github_pat_")){
      setMessage("login-status","Completa los datos del repositorio y usa un token de acceso detallado (github_pat_...).",true);return;
    }
    session={owner,repo,branch,token};$("token").value="";setBusy(true);setMessage("login-status","Comprobando acceso…");
    try{
      const user=await api("/user");
      const repoData=await api(repoPath());
      if(!repoData.permissions?.push)throw new Error("Esta cuenta no tiene permiso de escritura en el repositorio.");
      await readCatalog();
      $("identity").textContent=user.login+" · "+owner+"/"+repo+" · "+branch;
      $("login").hidden=true;$("dashboard").hidden=false;list();setMessage("login-status","");setMessage("notice","");
    }catch(e){session=null;catalog=null;head=null;setMessage("login-status",e.message||"No se pudo conectar.",true);}
    finally{setBusy(false);}
  });
  $("logout").onclick=()=>{
    if(busy||!leaveEditor())return;
    session=null;catalog=null;head=null;$("identity").textContent="";$("project-list").replaceChildren();$("dashboard").hidden=true;$("login").hidden=false;setMessage("login-status","Sesión cerrada.");
  };
  $("new-project").onclick=()=>openEditor();
  $("cancel").onclick=()=>leaveEditor();
  $("project-form").addEventListener("input",()=>dirty=true);
  $("files").addEventListener("change",async e=>{
    if(busy)return;
    const files=Array.from(e.target.files);e.target.value="";
    if(photos.length+files.length>maxPhotos){setMessage("edit-status","Puedes añadir hasta "+maxPhotos+" fotos por trabajo.",true);return;}
    setBusy(true);let failures=[];
    try{
      for(let i=0;i<files.length;i++){
        setMessage("edit-status","Preparando foto "+(i+1)+" de "+files.length+"…");
        try{photos.push(await compress(files[i]));dirty=true;}catch(err){failures.push(err.message);}
      }
      preview();setMessage("edit-status",failures.length?failures.join(" "):"Fotos preparadas. Presiona Publicar trabajo.",Boolean(failures.length));
    }finally{setBusy(false);}
  });
  $("project-form").addEventListener("submit",async e=>{
    e.preventDefault();if(busy||!session)return;
    if(!photos.length){setMessage("edit-status","Agrega al menos una fotografía.",true);return;}
    const title=$("title").value.trim();
    if(!title){setMessage("edit-status","Escribe el nombre del trabajo.",true);return;}
    const p={id:editId||crypto.randomUUID(),title,category:$("category").value,description:$("description").value.trim(),photos:photos.map(p=>p.path)};
    const next={version:1,projects:editId?catalog.projects.map(x=>x.id===editId?p:x):[p,...catalog.projects]};
    setBusy(true);
    try{Catalog.validate(next);await publish(next,photos.filter(p=>p.blob),"Galería C&C SpA: "+p.title);finish("Trabajo publicado.");}
    catch(e){setMessage("edit-status",e.message||"No fue posible publicar.",true);}
    finally{setBusy(false);}
  });
  $("delete-project").onclick=async()=>{
    if(busy||!editId||!confirm("¿Quitar este trabajo de la galería pública?"))return;
    const next={version:1,projects:catalog.projects.filter(p=>p.id!==editId)};
    setBusy(true);
    try{await publish(next,[],"Galería C&C SpA: retirar trabajo");finish("Trabajo retirado de la galería.");}
    catch(e){setMessage("edit-status",e.message||"No fue posible eliminar.",true);}
    finally{setBusy(false);}
  };
  if(location.hostname.endsWith(".github.io")){
    $("owner").value=location.hostname.slice(0,-10);
    $("repo").value=location.pathname.split("/").filter(Boolean).length>1?location.pathname.split("/").filter(Boolean)[0]:location.hostname;
  }
  window.addEventListener("beforeunload",e=>{if(dirty||busy){e.preventDefault();e.returnValue="";}});
  window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
})();
