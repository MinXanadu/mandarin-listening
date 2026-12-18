(function(){
  'use strict';
  function $(id){ return document.getElementById(id); }
  function node(parent,tag,text,cls){
    var e=document.createElement(tag);
    if(cls)e.className=cls;
    if(text!==undefined)e.textContent=text;
    parent.appendChild(e);
    return e;
  }
  function button(parent,text,action,cls){
    var b=node(parent,'button',text,cls);
    b.type='button';b.onclick=action;return b;
  }
  function clear(el){while(el.firstChild)el.removeChild(el.firstChild);}
  var N,items,idx,current,attempt,states={},audio,request,loading=false;
  var types={mc:'选择正确答案',tf:'判断正误',fill:'听后填空'};
  var letters='ABCD';
  function time(n){n=Math.round(n);return ('0'+Math.floor(n/60)).slice(-2)+':'+('0'+n%60).slice(-2);}
  function fresh(){
    return items.map(function(q){
      var data={heard:false,values:[]};
      for(var n=0;n<(q.type==='mc'?1:q.items.length);n++)data.values.push('');
      return data;
    });
  }
  function completed(a){return a.heard&&a.values.every(function(s){return s.trim()!=='';});}
  function progress(){
    var count=0;
    attempt.forEach(function(a,j){
      var full=completed(a),b=$('steps').children[j];
      if(full)count++;
      b.textContent=(full?'✓ ':'')+'第'+(j+1)+'题';
      b.className=(full?'filled ':'')+(j===idx?'sel':'');
      b.setAttribute('aria-current',j===idx?'step':'false');
    });
    $('count').textContent='已答 '+count+' / '+items.length+' 题';
    $('submit').disabled=loading||count!==items.length;
    $('prev').disabled=loading||idx===0;
    $('next').disabled=loading||idx===items.length-1;
  }
  function release(){
    if(audio){audio.pause();audio=null;}
    var players=$('report').querySelectorAll('audio');
    for(var j=0;j<players.length;j++)players[j].pause();
  }
  function lesson(l){
    if(request){request.abort();request=null;}
    release();loading=false;clear($('report'));$('report').hidden=true;$('paper').hidden=false;
    N=String(l);items=lessons[N];
    attempt=states[N]||(states[N]=fresh());
    $('progress').textContent='第 '+N+' 课';
    $('submit').textContent='提交本课';
    clear($('steps'));
    items.forEach(function(q,j){button($('steps'),'',function(){if(!loading)openQuestion(j);});});
    Object.keys(lessons).forEach(function(k){
      $('l'+k).className=k===N?'sel':'';
      $('l'+k).setAttribute('aria-current',k===N?'page':'false');
    });
    var j=0;
    while(j<items.length-1&&completed(attempt[j]))j++;
    openQuestion(j);window.scrollTo(0,0);
  }
  function openQuestion(j){
    release();idx=j;current=items[j];var a=attempt[j];
    $('type').textContent='第 '+(j+1)+' 题 · '+types[current.type];
    clear($('audio'));
    var player=audio=node($('audio'),'audio');
    var bar=$('bar'),preview=null,pending=null,missing=null;
    player.preload='none';
    player.src='clips/'+current.id+'.mp3';
    function duration(){return isFinite(player.duration)&&player.duration>0?player.duration:current.seconds;}
    function update(){
      if(audio!==player)return;
      var length=duration(),pos=preview!==null?preview:pending!==null?pending:player.currentTime;
      if(preview===null){
        bar.max=length;
        bar.value=pos;
      }
      bar.style.setProperty('--fill',Math.min(100,100*pos/length)+'%');
      bar.setAttribute('aria-valuetext',time(pos)+' / '+time(length));
      $('time').textContent=time(pos)+' / '+time(length);
      $('play').textContent=missing!==null?'▶ 补听':player.ended?'↺ 再听一遍':player.paused?(pos?'▶ 继续播放':'▶ 播放录音'):'Ⅱ 暂停';
    }
    function message(s){if(audio===player)$('message').textContent=s;}
    function failed(){message('录音未能播放，请检查网络后重试。Coba lagi.');}
    function applySeek(){
      if(audio!==player||pending===null||!player.readyState)return;
      player.currentTime=Math.min(pending,duration());
      pending=null;
      update();
    }
    // Preview locally while dragging. Only seek the MP3 when the position is committed.
    bar.oninput=function(){preview=Number(bar.value);update();};
    bar.onchange=function(){
      pending=Number(bar.value);preview=null;missing=null;
      message('');
      if(player.readyState)applySeek();
      else {player.preload='metadata';player.load();}
      update();
    };
    bar.onblur=bar.onpointercancel=function(){preview=null;update();};
    function play(restart){
      if(loading)return;
      if(player.error)player.load();
      if(restart||missing!==null){
        pending=restart?0:missing;
        missing=null;message('');applySeek();
      }
      player.playbackRate=Number($('rate').value);
      try{
        var p=player.play();
        if(p&&p.catch)p.catch(function(e){if(e.name!=='AbortError')failed();});
      }catch(e){failed();}
    }
    player.onloadedmetadata=function(){applySeek();update();};
    player.onplay=player.onpause=player.ontimeupdate=player.onseeked=update;
    player.onwaiting=function(){message('加载中…');};
    player.onplaying=function(){message('');update();};
    player.onerror=failed;
    player.onended=function(){
      if(audio!==player)return;
      // A seek to the end must not unlock the exercise without listening.
      if(!a.heard){
        var played=player.played,through=0;
        for(var k=0;k<played.length;k++){
          if(played.start(k)>through+0.25)break;
          through=played.end(k);
        }
        if(through<duration()-0.25){
          missing=through;
          message('还有一段没听完，点「补听」从 '+time(through)+' 继续。');
          update();return;
        }
      }
      if(!a.heard){a.heard=true;answerArea();progress();}
      message('');update();
    };
    $('play').onclick=function(){if(player.paused)play(player.ended&&missing===null);else player.pause();};
    $('repeat').onclick=function(){play(true);};
    $('rate').onchange=function(){player.playbackRate=Number(this.value);};
    message('');update();answerArea();progress();
  }
  function answerArea(){
    var a=attempt[idx],q=current,root=$('panel');
    clear(root);
    if(!a.heard){
      var lock=node(root,'div',undefined,'box locked');
      node(lock,'strong','听完这段录音，即可作答');
      node(lock,'p','Dengarkan sampai selesai untuk membuka soal.','sub');
      return;
    }
    var box=node(root,'div',undefined,'box');
    node(box,'h3',q.prompt);
    function opt(parent,k,v,label,cls){
      var b=button(parent,label,function(){
        if(loading)return;
        a.values[k]=v;
        var buttons=parent.querySelectorAll('button');
        for(var i=0;i<buttons.length;i++)buttons[i].setAttribute('aria-pressed',buttons[i]===b?'true':'false');
        progress();
      },cls);
      b.setAttribute('aria-pressed',a.values[k]===v?'true':'false');
      return b;
    }
    if(q.type==='fill')node(box,'p','可以边重听边填写。时间可用汉字或数字。','sub');
    q.items.forEach(function(s,j){
      if(q.type==='mc'){
        var b=opt(box,0,letters[j],'','answer');
        node(b,'b',letters[j]);node(b,'span',s);
      }else if(q.type==='tf'){
        var pair=node(box,'div',undefined,'pair tf');
        pair.setAttribute('role','group');pair.setAttribute('aria-label',s);
        node(pair,'span',(j+1)+'. '+s);opt(pair,j,'T','√ 对');opt(pair,j,'F','× 错');
      }else{
        var label=node(box,'label',undefined,'pair');
        node(label,'span',(j+1)+'. '+s);
        var input=node(label,'input');
        input.autocomplete='off';input.maxLength=40;input.value=a.values[j];input.placeholder='第 '+(j+1)+' 空';
        input.oninput=function(){a.values[j]=input.value;progress();};
      }
    });
  }
  function norm(value){
    var s=value.trim().replace(/[\s。！？,，、.]/g,'').replace(/[０-９]/g,function(d){return String.fromCharCode(d.charCodeAt(0)-65248);}).replace(/：/g,':');
    return s.replace(/點/g,'点').replace(/兩/g,'两').replace(/兒/g,'儿').replace(/學/g,'学').replace(/語/g,'语').replace(/漢/g,'汉').replace(/習/g,'习').replace(/圖/g,'图').replace(/書/g,'书').replace(/館/g,'馆').replace(/報/g,'报').replace(/開/g,'开').replace(/會/g,'会').replace(/極/g,'极').replace(/讓/g,'让').replace(/請/g,'请').replace(/業/g,'业').replace(/餘/g,'余').replace(/愛/g,'爱').replace(/談/g,'谈').replace(/飯/g,'饭');
  }
  function matches(value,key){
    var v=norm(value),k=norm(key);
    if(v===k||v===k.replace(/儿$/,''))return true;
    function parse(s){
      var m=s.replace(/^(早上|上午|中午|下午|晚上)/,'').match(/^([零〇一二三四五六七八九十两0-9]+)(?:点|时|:)(半|[零〇一二三四五六七八九十两0-9]*)(?:分)?$/);
      if(!m)return null;
      function number(t){
        if(!t)return 0;
        var a=t.replace(/[零〇一二三四五六七八九两]/g,function(x){return x==='两'?'2':x==='〇'?'0':String('零一二三四五六七八九'.indexOf(x));}).split('十');
        return a.length===1?Number(a[0]):Number(a[0]||1)*10+Number(a[1]||0);
      }
      var h=number(m[1]), min=m[2]==='半'?30:number(m[2]);
      if(min>59||h>23)return null;
      return [h,min];
    }
    var x=parse(v),y=parse(k);
    if(!x||!y||x[1]!==y[1])return false;
    return x[0]===y[0]||(x[0]===y[0]+12&&[2,3,11].indexOf(y[0])!==-1);
  }
  function pretty(q,v){
    if(q.type==='mc')return v+' · '+q.items[letters.indexOf(v)];
    if(q.type==='tf')return v==='T'?'√ 对':'× 错';
    return v;
  }
  function report(keys){
    release();
    var root=$('report'),score=0,total=0;
    clear(root);
    var result=node(root,'div',undefined,'result');
    node(result,'p','第 '+N+' 课 · 已提交');
    var mark=node(result,'b');
    node(result,'p','点开各题核对答案，听力原文可单独展开。');
    items.forEach(function(q,j){
      var data=keys[j],a=attempt[j],right=0;
      var detail=node(root,'details'),head=node(detail,'summary');
      node(detail,'p',q.prompt,'sub');
      data.answers.forEach(function(k,i){
        var v=a.values[i],ok=q.type==='fill'?matches(v,k):v===k;
        if(ok){score++;right++;}total++;
        var row=node(detail,'div',undefined,'reviewline');
        if(q.type!=='mc')node(row,'p',(i+1)+'. '+q.items[i]);
        node(row,'p',(ok?'✓ 答对了　':'× 你的答案　')+pretty(q,v),ok?'good':'bad');
        if(!ok)node(row,'p','参考答案　'+pretty(q,k),'good');
      });
      head.textContent='第 '+(j+1)+' 题 · '+types[q.type]+'　'+right+' / '+data.answers.length;
      var player=node(detail,'audio');player.controls=true;player.preload='none';player.src='clips/'+q.id+'.mp3';
      player.onplay=function(){var ps=root.querySelectorAll('audio');for(var r=0;r<ps.length;r++)if(ps[r]!==player)ps[r].pause();};
      detail.ontoggle=function(){if(!detail.open)player.pause();};
      var text=button(detail,'查看听力原文',function(){
        var hide=!script.hidden;
        script.hidden=hide;text.textContent=hide?'查看听力原文':'收起听力原文';
        text.setAttribute('aria-expanded',hide?'false':'true');
      });
      text.setAttribute('aria-expanded','false');
      var script=node(detail,'div',undefined,'transcript');script.hidden=true;
      data.text.split('_').forEach(function(s,i){
        if(i)node(script,'mark',data.answers[i-1]);
        script.appendChild(document.createTextNode(s));
      });
    });
    mark.textContent='答对 '+score+' / '+total+' 小题';
    button(root,'重新练习本课',function(){delete states[N];lesson(N);},'primary').style.marginTop='16px';
    $('paper').hidden=true;root.hidden=false;
    delete states[N];window.scrollTo(0,0);
  }
  function submit(){
    if(loading||!attempt.every(completed))return;
    loading=true;audio.pause();progress();$('submit').textContent='正在提交…';
    var xhr=request=new XMLHttpRequest();
    function failed(){
      if(request!==xhr)return;
      loading=false;request=null;progress();$('submit').textContent='重试提交';
      $('message').textContent='网络连接失败，作答已保留，请重试。';
    }
    xhr.open('GET','review/'+N+'.txt',true);xhr.timeout=15000;
    xhr.onerror=xhr.ontimeout=failed;
    xhr.onload=function(){
      if(request!==xhr)return;
      if(xhr.status!==200)return failed();
      try{
        var raw=atob(xhr.responseText.trim());
        var data=JSON.parse(decodeURIComponent(raw.replace(/[\s\S]/g,function(c){return '%'+('0'+c.charCodeAt(0).toString(16)).slice(-2);})));
        if(!attempt.every(completed))return failed();
        report(data);loading=false;request=null;
      }catch(e){failed();}
    };
    xhr.send();
  }
  $('prev').onclick=function(){openQuestion(idx-1);window.scrollTo(0,0);};
  $('next').onclick=function(){openQuestion(idx+1);window.scrollTo(0,0);};
  $('submit').onclick=submit;
  Object.keys(lessons).forEach(function(k){
    button($('lessons'),'第'+k+'课',function(){
      if(N===k)return;
      if(history.replaceState)history.replaceState(null,'','#'+k);
      lesson(k);
    }).id='l'+k;
  });
  function fromHash(){var hash=location.hash.slice(1);lesson(/^2[0-5]$/.test(hash)?hash:20);}
  window.onhashchange=fromHash;fromHash();
})();
