/**
 * Recebe os dados do app de cabine e grava na planilha.
 * Abas criadas automaticamente: Lançamentos, Ocorrências, Testes.
 * Fotos das ocorrências vão para a pasta "Cabine - fotos" no Google Drive.
 */
const ABA_LANC = 'Lançamentos';
const ABA_OCO = 'Ocorrências';
const PASTA_FOTOS = 'Cabine - fotos';
const ABA_TRAJ = 'Trajetos';
const PASTA_TRAJ = 'Cabine - trajetos';

const COLS_LANC = ['Recebido em','ID','Sessão','Quadra','Operação','Máquina','Nome da máquina','Operador','Início','Fim',
  'Horas trabalhando','Horas manobra','Horas paradas','Horas deslocamento','Horas de máquina','Área (ha)','Calda (L)','Cargas','Caixas',
  'Paradas por motivo','Ocorrências','Faixa (m)','Dispositivo','Simulado','Versão do app','Alertas de parada'];
const COLS_OCO = ['Recebido em','ID','Sessão','Quando','Quadra','Tipo','Operação','Máquina','Operador','Observação','Latitude','Longitude','Precisão (m)','Mapa','Foto','Dispositivo'];

const COLS_TRAJ = ['Recebido em','ID','Sessão','Máquina','Operação','Operador','Início','Fim','Trechos','Pontos','Distância trabalhando (km)','Faixa (m)','Trajeto (KML)','Dispositivo','Simulado'];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const msg = JSON.parse(e.postData.contents);
    const d = msg.dados || {};
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (msg.tipo === 'teste') {
      aba_(ss, 'Testes', ['recebido_em','dispositivo','enviado_em']).appendRow([new Date(), d.dispositivo, d.t]);
      return resp_({ok: true});
    }
    if (msg.tipo === 'lancamento') {
      const sh = aba_(ss, ABA_LANC, COLS_LANC);
      if (jaExiste_(sh, d.id)) return resp_({ok: true, repetido: true});
      const h = s => Math.round((Number(s) || 0) / 36) / 100; // segundos -> horas com 2 casas
      sh.appendRow([new Date(), d.id, d.sessao, d.quadra, d.operacao, d.maquina, d.maquina_nome, d.operador,
        new Date(d.inicio), new Date(d.fim), h(d.h_trabalho_s), h(d.h_manobra_s), h(d.h_paradas_s), h(d.h_deslocamento_s),
        h(d.h_trabalho_s) + h(d.h_manobra_s), d.area_ha, d.calda_l, d.cargas, d.caixas, d.paradas, d.ocorrencias,
        d.faixa_m, d.dispositivo, d.simulado ? 'sim' : 'não', d.versao, d.alertas || 0]);
      return resp_({ok: true});
    }
    if (msg.tipo === 'ocorrencia') {
      const sh = aba_(ss, ABA_OCO, COLS_OCO);
      if (jaExiste_(sh, d.id)) return resp_({ok: true, repetido: true});
      let foto = '';
      if (d.foto && String(d.foto).indexOf('data:image') === 0) {
        const b = Utilities.base64Decode(String(d.foto).split(',')[1]);
        const arq = pasta_().createFile(Utilities.newBlob(b, 'image/jpeg', `${d.quadra || 'sem-quadra'}_${d.tipo}_${d.id}.jpg`));
        foto = arq.getUrl();
      }
      sh.appendRow([new Date(), d.id, d.sessao, new Date(d.t), d.quadra, d.tipo, d.operacao, d.maquina, d.operador, d.obs,
        d.lat, d.lng, d.precisao_m, `https://www.google.com/maps?q=${d.lat},${d.lng}`, foto, d.dispositivo]);
      return resp_({ok: true});
    }
    if (msg.tipo === 'trajeto') {
      const sh = aba_(ss, ABA_TRAJ, COLS_TRAJ);
      if (jaExiste_(sh, d.id)) return resp_({ok: true, repetido: true});
      const nome = `${d.operacao}_${d.maquina}_${String(d.inicio).slice(0, 16).replace(/[:T]/g, '-')}.kml`;
      const arq = pasta_(PASTA_TRAJ).createFile(Utilities.newBlob(kml_(d), 'application/vnd.google-earth.kml+xml', nome));
      sh.appendRow([new Date(), d.id, d.sessao, d.maquina, d.operacao, d.operador, new Date(d.inicio), new Date(d.fim),
        d.trechos, d.pontos, d.dist_km, d.faixa_m, arq.getUrl(), d.dispositivo, d.simulado ? 'sim' : 'não']);
      return resp_({ok: true});
    }
    return resp_({ok: false, erro: 'tipo desconhecido'});
  } catch (err) {
    return resp_({ok: false, erro: String(err)});
  } finally {
    lock.releaseLock();
  }
}

function doGet() { return resp_({ok: true, app: 'cabine'}); }

function aba_(ss, nome, cols) {
  let sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    sh.appendRow(cols);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, cols.length).setFontWeight('bold');
  }
  return sh;
}
function jaExiste_(sh, id) {
  if (!id || sh.getLastRow() < 2) return false;
  return sh.getRange(2, 2, sh.getLastRow() - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext() !== null;
}
function pasta_(nome) {
  nome = nome || PASTA_FOTOS;
  const it = DriveApp.getFoldersByName(nome);
  return it.hasNext() ? it.next() : DriveApp.createFolder(nome);
}
/* KML do trajeto: cada trecho trabalhado vira uma linha com a cor da operação */
function kml_(d) {
  const hex = String(d.cor || '#22d3ee').replace('#', '');
  const cor = '99' + hex.slice(4, 6) + hex.slice(2, 4) + hex.slice(0, 2); // aabbggrr, 60% opaco
  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const linhas = (d.segs || []).map((seg, i) =>
    `<Placemark><name>Trecho ${i + 1}</name><styleUrl>#t</styleUrl><LineString><tessellate>1</tessellate><coordinates>` +
    seg.map(p => `${p[1]},${p[0]},0`).join(' ') + `</coordinates></LineString></Placemark>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>` +
    `<name>${esc(d.operacao)} · ${esc(d.maquina)} · ${esc(d.operador)}</name>` +
    `<description>Início ${esc(d.inicio)} · Fim ${esc(d.fim)} · ${d.dist_km} km trabalhando · faixa ${d.faixa_m} m</description>` +
    `<Style id="t"><LineStyle><color>${cor}</color><width>4</width></LineStyle></Style>${linhas}</Document></kml>`;
}
function resp_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
