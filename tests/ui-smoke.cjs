const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const mime = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8' };
async function main() {
  let server = null;
  let base = process.env.CAREER_TREE_URL;
  if (!base) {
    server = http.createServer((req,res) => {
      const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const file = path.resolve(root, '.' + pathname);
      if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403);res.end();return; }
      const target = pathname === '/' ? path.join(root,'index.html') : file;
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) { res.writeHead(404);res.end();return; }
      res.setHeader('content-type',mime[path.extname(target)]||'application/octet-stream');
      fs.createReadStream(target).pipe(res);
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    base='http://127.0.0.1:'+server.address().port+'/';
  }
  const browser = await chromium.launch({ headless:true });
  try {
    const page = await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base,{waitUntil:'networkidle'});
    await page.getByRole('button',{name:'Создать демонстрационный профиль'}).click();
    await page.locator('#onboarding [data-wizard-next]').click();
    await page.locator('[data-wizard-role="qa"]').click();
    await page.locator('[data-wizard-grade="j1"]').click();
    await page.locator('#onboarding [data-wizard-next]').click();
    await page.locator('[data-wizard-finish]').click();
    await page.locator('#profile.active h2').first().waitFor();
    await page.locator('[data-tab="qualification"]').click();
    await page.locator('#qualification.active h2').first().waitFor();
    const cards=await page.locator('#qualification .qualification-item').count();
    if(cards!==23) throw new Error('Ожидалось 23 уникальных QA-критерия, найдено '+cards);
    await page.locator('[data-tab="map"]').click();
    await page.locator('#map.active .cell-pos.current').waitFor();
    await page.locator('#map.active .cell-pos.next').waitFor();
    await page.locator('#logout-btn').click();
    await page.locator('[data-demo-admin]').click();
    await page.locator('[data-admin-tab=weights]').click();
    await page.locator('#weights-role-select').selectOption('qa');
    
    if(await page.locator('[data-category-weight]').count()!==27) throw new Error('Ожидались веса трёх категорий для девяти грейдов.');
    await page.locator('[data-weight-grade=j1][data-category-weight=Hard]').fill('56');
    await page.locator('[data-weight-grade=j1][data-category-weight=Soft]').fill('20');
    await page.locator('[data-weight-grade=j1][data-category-weight=Project]').fill('24');
    await page.locator('[data-save-category-weights]').click();
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('career_tree_db_v4')).config.categoryWeights.qa.j1);
    if(saved.Hard!==56||saved.Soft!==20||saved.Project!==24) throw new Error('Веса не сохранились в профиле локального демо.');
    if(errors.length) throw new Error('Ошибки страницы: '+errors.join('; '));
    process.stdout.write('UI smoke passed: profile, QA qualification, map, and editable category weights. '+base+'\\n');
  } finally { await browser.close();if(server)await new Promise(resolve=>server.close(resolve)); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
