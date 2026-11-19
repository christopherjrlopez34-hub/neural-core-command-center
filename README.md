# neural-core-command-<!-- ... existing code ... -->
        <!-- Terminal Header -->
        <div class="p-4 border-b border-slate-800 bg-slate-950/70 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-300 font-mono font-bold text-xs">AI</div>
            <div>
              <h2 class="text-sm font-bold text-white">Neural Core Directive Console</h2>
              <p class="text-[11px] font-mono text-slate-400">Natural language orchestration &amp; automated revenue synthesis</p>
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-mono text-[11px]">STREAM: READY</span>
        </div>

        <!-- n8n Webhook URL Configuration Bar -->
        <div class="px-4 py-2.5 bg-slate-950/90 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="flex items-center gap-2 flex-1 min-w-0">
            <span id="n8n-hook-status" class="shrink-0 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-slate-800 text-slate-400 border border-slate-700">n8n: OFF</span>
            <input
              id="n8n-webhook-input"
              type="url"
              placeholder="n8n Webhook URL (e.g., https://your-n8n.app/webhook/directive)"
              onkeydown="if (event.key === 'Enter') { event.preventDefault(); saveN8nWebhook(); }"
              class="flex-1 min-w-0 bg-slate-900 border border-slate-700 focus:border-cyan-500 rounded-lg px-3 py-1.5 text-xs font-mono text-white placeholder-slate-500 outline-none"
            />
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onclick="saveN8nWebhook()"
              class="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-xs font-mono font-semibold transition"
            >
              Save
            </button>
            <button
              type="button"
              onclick="testN8nWebhookPing()"
              class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-purple-500/40 text-purple-300 text-xs font-mono font-semibold transition"
            >
              Test Ping
            </button>
          </div>
        </div>

        <!-- Preset Directive Buttons -->
<!-- ... existing code ... -->
    function loadState() {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          return {
            isDemo: typeof parsed.isDemo === 'boolean' ? parsed.isDemo : true,
            activeTab: parsed.activeTab || 'home',
            visualizerMode: parsed.visualizerMode || 'neural',
            n8nWebhookUrl: typeof parsed.n8nWebhookUrl === 'string' ? parsed.n8nWebhookUrl : '',
            departments: Array.isArray(parsed.departments) ? parsed.departments : JSON.parse(JSON.stringify(INITIAL_DEPARTMENTS)),
            approvals: Array.isArray(parsed.approvals) ? parsed.approvals : JSON.parse(JSON.stringify(INITIAL_APPROVALS)),
            ledger: Array.isArray(parsed.ledger) ? parsed.ledger : JSON.parse(JSON.stringify(INITIAL_LEDGER)),
            logs: Array.isArray(parsed.logs) ? parsed.logs : [
              '[SYSTEM] NEURAL CORE v4.2 initialized. All 6 department conduits online.',
              '[FINANCE] Stripe webhook listener bound to /api/v1/webhooks/stripe.',
              '[SALES] Autonomous checkout optimization active (+14.2% conversion velocity).'
            ]
          };
        }
      } catch (e) {}
      return {
        isDemo: true,
        activeTab: 'home',
        visualizerMode: 'neural',
        n8nWebhookUrl: '',
        departments: JSON.parse(JSON.stringify(INITIAL_DEPARTMENTS)),
        approvals: JSON.parse(JSON.stringify(INITIAL_APPROVALS)),
        ledger: JSON.parse(JSON.stringify(INITIAL_LEDGER)),
        logs: [
          '[SYSTEM] NEURAL CORE v4.2 initialized. All 6 department conduits online.',
          '[FINANCE] Stripe webhook listener bound to /api/v1/webhooks/stripe.',
          '[SALES] Autonomous checkout optimization active (+14.2% conversion velocity).'
        ]
      };
    }
// ... existing code ...
      renderFloorplan();
      renderDepartments();
      renderConsoleLogs();
      renderApprovals();
      renderLedger();
    }

    // ==================== N8N WEBHOOK INTEGRATION ====================
    function syncN8nWebhookUI() {
      const input = document.getElementById('n8n-webhook-input');
      const badge = document.getElementById('n8n-hook-status');
      const url = (state.n8nWebhookUrl || '').trim();
      if (input && document.activeElement !== input) {
        input.value = url;
      }
      if (badge) {
        if (url) {
          badge.textContent = 'n8n: READY';
          badge.className = 'shrink-0 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-500/40';
        } else {
          badge.textContent = 'n8n: OFF';
          badge.className = 'shrink-0 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-slate-800 text-slate-400 border border-slate-700';
        }
      }
    }

    function saveN8nWebhook() {
      const input = document.getElementById('n8n-webhook-input');
      const nextUrl = input ? input.value.trim() : '';
      state.n8nWebhookUrl = nextUrl;
      saveState();
      syncN8nWebhookUI();
      if (nextUrl) {
        showToast('n8n WEBHOOK SAVED', 'Directives will POST JSON to your configured endpoint.', 'cyan');
      } else {
        showToast('n8n WEBHOOK CLEARED', 'Webhook URL removed; running locally only.', 'amber');
      }
    }

    async function postToN8nWebhook(url, payload, label = 'DIRECTIVE') {
      const controller = new AbortController();
      const timeoutMs = 8000;
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timer);

        const rawText = await res.text();
        let parsedBody = rawText;
        if (rawText) {
          try {
            parsedBody = JSON.stringify(JSON.parse(rawText));
          } catch (_) {
            parsedBody = rawText.slice(0, 140);
          }
        }

        if (!res.ok) {
          const errMsg = `[${timeStr}] [n8n ${label}] Failed (HTTP ${res.status})${parsedBody ? ': ' + parsedBody : ''}`;
          state.logs.unshift(errMsg);
          saveState();
          renderConsoleLogs();
          showToast('n8n WEBHOOK ERROR', `HTTP ${res.status} returned for ${label.toLowerCase()}.`, 'amber');
          return;
        }

        const okMsg = `[${timeStr}] [n8n ${label}] OK (${res.status})${parsedBody ? ' -> ' + parsedBody : ' -> Dispatched'}`;
        state.logs.unshift(okMsg);
        saveState();
        renderConsoleLogs();
        showToast('n8n WEBHOOK OK', `${label} delivered (${res.status}).`, 'emerald');
      } catch (err) {
        clearTimeout(timer);
        const timedOut = err && err.name === 'AbortError';
        const reason = timedOut ? `Timed out after ${timeoutMs / 1000}s` : (err && err.message ? err.message : 'Network error');
        state.logs.unshift(`[${timeStr}] [n8n ${label}] Failed (${reason}).`);
        saveState();
        renderConsoleLogs();
        showToast('n8n WEBHOOK FAILED', reason, 'amber');
      }
    }

    async function testN8nWebhookPing() {
      const input = document.getElementById('n8n-webhook-input');
      const url = ((input && input.value.trim()) || state.n8nWebhookUrl || '').trim();
      if (!url) {
        showToast('NO WEBHOOK URL', 'Enter and save an n8n Webhook URL first.', 'amber');
        return;
      }
      if (input && input.value.trim() !== state.n8nWebhookUrl) {
        state.n8nWebhookUrl = url;
        saveState();
        syncN8nWebhookUI();
      }

      const payload = {
        event: 'ping',
        source: 'neural_core_command_center',
        mode: state.isDemo ? 'DEMO' : 'LIVE',
        timestamp: new Date().toISOString()
      };
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      state.logs.unshift(`[${timeStr}] [n8n PING] Sending ping (${payload.mode})...`);
      saveState();
      renderConsoleLogs();
      await postToN8nWebhook(url, payload, 'PING');
    }

    // ==================== NAVIGATION & MODES ====================
// ... existing code ...
    function toggleWorkspaceMode() {
      state.isDemo = !state.isDemo;
      if (!state.isDemo) {
        state.ledger = state.ledger.filter(tx => tx.mode === 'LIVE');
        showToast('DEMO DATA CLEARED', 'Switched to Live Revenue Mode ($0.00 baseline).', 'emerald');
      } else {
        const preservedWebhookUrl = state.n8nWebhookUrl || '';
        state.departments = JSON.parse(JSON.stringify(INITIAL_DEPARTMENTS));
        state.ledger = JSON.parse(JSON.stringify(INITIAL_LEDGER));
        state.approvals = JSON.parse(JSON.stringify(INITIAL_APPROVALS));
        state.n8nWebhookUrl = preservedWebhookUrl;
        showToast('DEMO MODE RESTORED', 'Loaded 32 sample ecosystem items.', 'amber');
      }
      saveState();
      renderAll();
    }
// ... existing code ...
    // ==================== AI CONSOLE ====================
    function renderConsoleLogs() {
      syncN8nWebhookUI();
      const stream = document.getElementById('console-stream');
      if (!stream) return;
      stream.innerHTML = state.logs.map(line => {
        const isCmd = line.startsWith('>');
        return `<div class="${isCmd ? 'text-cyan-300 font-semibold' : 'text-slate-300'} leading-relaxed">${line}</div>`;
      }).join('');
    }

    function triggerPresetPrompt(text) {
      document.getElementById('console-input').value = text;
      handleConsoleSubmit(new Event('submit'));
    }

    function handleConsoleSubmit(e) {
      e.preventDefault();
      const input = document.getElementById('console-input');
      const cmd = input.value.trim();
      if (!cmd) return;
      input.value = '';

      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const projected = Number((Math.floor(Math.random() * 220) + 89).toFixed(2));
      const modeStr = state.isDemo ? 'DEMO' : 'LIVE';

      state.logs.unshift(`[${timeStr}] [AI CORE] Compiled directive into Approval Gate (+${money(projected)} est. impact).`);
      state.logs.unshift(`> ${cmd}`);

      state.approvals.unshift({
        id: 'ap-' + Date.now(),
        dept: 'AI CORE',
        title: `Execute: "${cmd.slice(0, 52)}${cmd.length > 52 ? '...' : ''}"`,
        impact: `+${money(projected)} projected settlement`,
        amount: projected,
        time: 'Just now'
      });

      saveState();
      renderAll();
      showToast('DIRECTIVE QUEUED', 'Review and sign off in the Approval Queue tab.', 'purple');

      const webhookUrl = (state.n8nWebhookUrl || '').trim();
      if (webhookUrl) {
        postToN8nWebhook(
          webhookUrl,
          {
            event: 'directive_submitted',
            directive: cmd,
            mode: modeStr,
            timestamp: new Date().toISOString()
          },
          'DIRECTIVE'
        );
      }
    }
// ... existing code ...
