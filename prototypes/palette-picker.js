// One picker for the editor and the side-by-side study.
const PingoPalettes = (() => {
  const names = {mel:'Mel', grafite:'Grafite', brasa:'Brasa', caju:'Caju', mata:'Mata', cacau:'Cacau'}
  function mount(host, current, onSelect, choices=names) {
    host.classList.add('palette-picker')
    host.setAttribute('role','group')
    for (const [id,label] of Object.entries(choices)) {
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.palette = id
      button.setAttribute('aria-pressed', String(current === id))
      button.innerHTML = `<span aria-hidden="true"></span>${label}`
      button.onclick = () => {
        for (const option of host.children) option.setAttribute('aria-pressed',String(option===button))
        onSelect(id)
      }
      host.append(button)
    }
  }
  function mountTones(host, current, onSelect) {
    host.classList.add('tone-picker')
    host.setAttribute('role','group')
    for (const [id,{label,base}] of Object.entries(PingoMotion.tones)) {
      const button = document.createElement('button')
      button.type='button'
      button.dataset.tone=id
      button.style.setProperty('--tone',base)
      button.setAttribute('aria-pressed',String(id===current))
      button.innerHTML=`<span data-bot="sample" data-sample="${id}" aria-hidden="true"></span>${label}`
      button.onclick=()=>{
        for (const option of host.children) option.setAttribute('aria-pressed',String(option===button))
        onSelect(id)
      }
      host.append(button)
    }
  }
  return {mount,mountTones,names}
})()
