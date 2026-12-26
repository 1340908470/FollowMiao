// Only bundled into the Windows app, before the shared page controller.
(() => {
  const channel = window.chrome.webview;
  document.querySelector('#nativeHelp').textContent =
    '金点会临时替换 Windows 常用指针。右上角转圈表示后台工作，围着金点转圈表示忙碌。关窗后仍会跟随，右键托盘猫咪暂停或退出即可还原。';
  const quit = document.createElement('button');
  quit.type = 'button';
  quit.textContent = '退出跟屁喵';
  quit.style.cssText = 'width:100%;margin-top:14px;padding:9px;background:#f3f0e9;font-size:13px';
  quit.onclick = () => channel.postMessage('quit');
  document.querySelector('#settings').append(quit);
  window.followMiaoHost = {
    postMessage({type, data}) {
      if (type === 'prefs') {
        channel.postMessage([type, data.coat, data.scale, data.rate, +data.prints, +data.reduce].join(' '));
      } else if (['enable', 'dot', 'ready', 'startup', 'startupStatus'].includes(type)) {
        channel.postMessage(type + ' ' + Number(data));
      }
    }
  };
  channel.addEventListener('message', ({data}) => {
    if (data.startup !== undefined) window.receiveStartup(data.startup);
    if (data.preview !== undefined) window.receivePreview(data.preview);
    if (data.prefs) {
      window.receivePrefs(data.prefs, data.enabled, data.dot);
      const style = document.body.style;
      for (const [name,value] of Object.entries({spot:'auto',hover:'pointer',beam:'text',resize:'ew-resize',loose:'grab'})) {
        if (data.dot && data.enabled) style.removeProperty('--' + name);
        else style.setProperty('--' + name, value);
      }
    }
  });
})();
