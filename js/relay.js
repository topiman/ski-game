'use strict';
// 备用线路：两台设备不能直连时（例如酒店 Wi-Fi 把设备互相隔开），改走公共 MQTT 服务器转发。
// 只用到 MQTT 3.1.1 里很小的一部分：连接、订阅、QoS 0 收发、心跳。
// 实测（2026-12-31）：emqx 每条连接每秒最多转约 10 条，多的直接丢；hivemq 每秒 70 条也不丢。所以 hivemq 优先，emqx 只在它不通时用，而且要发得慢。mosquitto 的测试服务器常常连不上，不用。
const RELAYS = window.RELAYS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker-cn.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const relayGap = url => /emqx/.test(url) ? 135 : 50; // 两包位置之间至少隔多少毫秒
function mqttLink(url, topic, onUp, onMsg) { // topic 可以是一个或几个
  // 一条到某台服务器的连接，断了会自己重连
  const enc = new TextEncoder(), dec = new TextDecoder(); let ws = null, up = false, dead = false, timer = 0, wait = 1000;
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const pack = (head, ...parts) => { let n = parts.reduce((a, p) => a + p.length, 0); const len = [], out = []; do { let d = n % 128; n = n / 128 | 0; if (n) d |= 128; len.push(d); } while (n); let size = 1 + len.length; for (const p of parts) size += p.length; const u = new Uint8Array(size); u.set([head, ...len]); let o = 1 + len.length; for (const p of parts) { u.set(p, o); o += p.length; } return u; };
  function connect() {
    if (dead) return; let buf = new Uint8Array(0), s; try { s = ws = new WebSocket(url, 'mqtt'); } catch { return; } s.binaryType = 'arraybuffer';
    const guard = setTimeout(() => s.close(), 9000);
    s.onopen = () => s.send(pack(0x10, str('MQTT'), [4, 2, 0, 60], str('xfxd' + Math.random().toString(36).slice(2, 14))));
    s.onmessage = e => {
      const add = new Uint8Array(e.data), all = new Uint8Array(buf.length + add.length); all.set(buf); all.set(add, buf.length); buf = all;
      for (;;) {
        let n = 0, k = 1, m = 1, b; if (buf.length < 2) return; do { if (k >= buf.length) return; b = buf[k++]; n += (b & 127) * m; m *= 128; } while (b & 128 && k < 5); if (buf.length < k + n) return;
        const type = buf[0] >> 4, body = buf.subarray(k, k + n); buf = buf.slice(k + n);
        if (type === 2) { if (body[1]) return s.close(); s.send(pack(0x82, [0, 1], ...[topic].flat().flatMap(t => [str(t), [0]]))); }
        else if (type === 9) { clearTimeout(guard); up = true; wait = 1000; timer = setInterval(() => s.readyState === 1 && s.send(new Uint8Array([0xc0, 0])), 25000); onUp(); }
        else if (type === 3) { const t = body[0] << 8 | body[1]; let d; try { d = JSON.parse(dec.decode(body.subarray(2 + t))); } catch { continue; } if (d && typeof d === 'object') onMsg(d); }
      }
    };
    s.onclose = () => { clearTimeout(guard); clearInterval(timer); if (ws !== s) return; up = false; if (!dead) setTimeout(connect, wait = Math.min(15000, wait * 1.6)); };
  }
  connect();
  return { url, gap: relayGap(url), slow: /emqx/.test(url), get up() { return up; }, get load() { return ws?.bufferedAmount || 0; }, send(to, o) { if (up && ws.readyState === 1) ws.send(pack(0x30, str(to), enc.encode(JSON.stringify(o)))); }, close() { dead = true; up = false; clearInterval(timer); try { ws?.close(); } catch { } } };
}
