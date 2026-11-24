export const styles = `
.mwb{container:mwb / inline-size;inline-size:100%;min-inline-size:0;color:var(--dsw-alias-label-primary,CanvasText);font:inherit;font-size:14px;line-height:1.45}
.mwb,.mwb *,.mwb *::before,.mwb *::after{box-sizing:border-box}
.mwb[data-scroll=y]{display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--dsw-alias-scrollbar-thumb,var(--wb-line)) transparent}
.mwb[data-scroll=y]::-webkit-scrollbar{inline-size:10px}
.mwb[data-scroll=y]::-webkit-scrollbar-thumb{border:2px solid transparent;border-radius:100vw;background:var(--dsw-alias-scrollbar-thumb,var(--wb-line));background-clip:content-box}
.mwb[data-scroll=y] .mwb-shell{flex:1;display:flex;flex-direction:column;min-block-size:0}
.mwb[data-scroll=y] .mwb-console-top{position:sticky;inset-block-start:0;z-index:4;background:var(--wb-surface)}
.mwb[data-scroll=y] .mwb-grid{flex:1;min-block-size:0;overflow:hidden;align-items:stretch;grid-template-rows:minmax(0,1fr)}
.mwb[data-scroll=y] .mwb-grid>.mwb-directory,.mwb[data-scroll=y] .mwb-grid>.mwb-detail,.mwb[data-scroll=y] .mwb-grid>.mwb-dashboard{overflow-y:auto;min-block-size:0}
.mwb[data-scroll=y] .mwb-statusbar{position:sticky;inset-block-end:0;z-index:4;background:var(--wb-surface)}
.mwb-shell{--wb-ink:var(--dsw-alias-label-primary,CanvasText);--wb-sub:var(--dsw-alias-label-secondary,CanvasText);--wb-line:var(--dsw-alias-border-l2,GrayText);--wb-line-soft:color-mix(in srgb,var(--wb-line) 55%,transparent);--wb-surface:var(--dsw-alias-bg-layer-1,Canvas);--wb-surface-2:var(--dsw-alias-bg-layer-2,color-mix(in srgb,var(--wb-ink) 3%,var(--wb-surface)));--wb-hover:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2,Canvas));--wb-blue:var(--dsw-alias-state-business-primary,Highlight);--wb-on-blue:var(--dsw-alias-label-primary-foreground,HighlightText);--wb-good:var(--dsw-alias-state-success-primary,var(--wb-ink));--wb-warn:var(--dsw-alias-state-warn-primary,var(--wb-ink));--wb-warn-text:var(--dsw-alias-state-warn-label,var(--wb-ink));--wb-bad:var(--dsw-alias-label-error,var(--wb-ink));--wb-bad-mark:var(--dsw-alias-state-error-primary,var(--wb-bad));--wb-idle:var(--dsw-alias-state-idle-primary,var(--wb-sub));--wb-cat-1:oklch(62% .14 25);--wb-cat-2:oklch(62% .14 70);--wb-cat-3:oklch(62% .14 145);--wb-cat-4:oklch(62% .14 185);--wb-cat-5:oklch(62% .14 230);--wb-cat-6:oklch(62% .14 280);--wb-cat-7:oklch(62% .14 320);--wb-cat-8:oklch(62% .14 30);max-inline-size:100rem;margin-inline:auto;padding:clamp(12px,2.2%,28px) clamp(12px,2.4%,32px);overflow-wrap:anywhere}
@media (prefers-color-scheme:dark){.mwb-shell{--wb-cat-1:oklch(76% .11 25);--wb-cat-2:oklch(76% .11 70);--wb-cat-3:oklch(76% .11 145);--wb-cat-4:oklch(76% .11 185);--wb-cat-5:oklch(76% .11 230);--wb-cat-6:oklch(76% .11 280);--wb-cat-7:oklch(76% .11 320);--wb-cat-8:oklch(76% .11 30)}}
.mwb .mwb-vh{position:absolute;inline-size:1px;block-size:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.mwb :where(h1,h2,h3,p,ul,ol,dl,dd,pre){margin:0}
.mwb :where(h1,h2,h3){line-height:1.25}
.mwb :where(button,input,select,textarea){font:inherit;color:inherit;min-inline-size:0}
.mwb :where(button,input,select,textarea,[tabindex]):focus-visible{outline:2px solid var(--wb-blue);outline-offset:2px}
.mwb :where(h2[tabindex],h3[tabindex]):focus{outline:2px solid var(--wb-blue);outline-offset:3px}
.mwb .mwb-header,.mwb .mwb-pane-head,.mwb .mwb-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px 14px;flex-wrap:wrap;min-inline-size:0}
.mwb .mwb-console-top{min-inline-size:0;border-block-end:1px solid var(--wb-line-soft);margin-block-end:12px}
.mwb .mwb-header{padding-block:2px 10px}
.mwb .mwb-title-block{display:grid;gap:3px;min-inline-size:0}
.mwb .mwb-header-meta{color:var(--wb-sub);font-size:12px}
.mwb .mwb-meta-count{display:inline-flex;align-items:center;gap:5px;min-inline-size:0}
.mwb .mwb-title{display:flex;align-items:center;gap:9px;font-size:21px;font-size:clamp(20px,2.4cqi,26px);font-weight:700;letter-spacing:-.022em}
.mwb .mwb-title svg{flex:none}
.mwb .mwb-heading{font-size:19px;font-weight:660;letter-spacing:-.012em;max-inline-size:100%;min-inline-size:0}
.mwb .mwb-subhead{font-size:15px;font-weight:660;letter-spacing:-.008em;max-inline-size:100%;min-inline-size:0}
.mwb .mwb-muted,.mwb .mwb-hint{color:var(--wb-sub)}
.mwb .mwb-hint{display:block;font-size:12px;font-weight:400}
.mwb .mwb-num{font-variant-numeric:tabular-nums}
.mwb :where(.mwb-tech,pre,code){font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
.mwb .mwb-actions{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;min-inline-size:0}
.mwb .mwb-button{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--wb-line-soft);border-radius:8px;padding:5px 11px;min-block-size:34px;max-inline-size:100%;background:var(--wb-surface);text-align:center;cursor:pointer;overflow-wrap:anywhere;transition:background-color 140ms ease,border-color 140ms ease}
.mwb .mwb-button svg{flex:none}
.mwb .mwb-button[data-kind=primary]{color:var(--wb-on-blue);background:var(--wb-blue);border-color:transparent;font-weight:640}
.mwb .mwb-button[data-kind=quiet]{border-color:transparent;background:transparent;color:var(--wb-sub)}
.mwb .mwb-button[data-kind=danger]{color:var(--wb-bad);border-color:color-mix(in srgb,var(--wb-bad-mark) 32%,transparent)}
.mwb :where(button:disabled){opacity:.53;cursor:default}
@media (hover:hover){.mwb .mwb-button:not(:disabled):not([data-kind=primary]):hover,.mwb .mwb-tab:not([aria-selected=true]):hover,.mwb .mwb-switch:not(:disabled):hover{background:var(--wb-hover)}.mwb .mwb-button[data-kind=primary]:not(:disabled):hover{filter:brightness(.94)}}
.mwb .mwb-messages{display:grid;gap:8px}
.mwb .mwb-messages:not(:empty){margin-block:2px 12px}
.mwb .mwb-notice{border:1px solid var(--wb-line-soft);border-inline-start:3px solid var(--wb-line);border-radius:10px;padding:9px 12px;background:var(--wb-surface-2);overflow-wrap:anywhere}
.mwb .mwb-notice[data-tone=error]{border-inline-start-color:var(--wb-bad-mark);background:color-mix(in srgb,var(--wb-bad-mark) 8%,var(--wb-surface))}
.mwb .mwb-notice[data-tone=warn]{border-inline-start-color:var(--wb-warn);background:color-mix(in srgb,var(--wb-warn) 8%,var(--wb-surface))}
.mwb .mwb-distribution{display:inline-flex;align-items:stretch;gap:3px;border:1px solid var(--wb-line-soft);border-radius:10px;padding:3px;margin-block:0 2px;background:var(--wb-surface-2);max-inline-size:100%;min-inline-size:0}
.mwb .mwb-segment{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-block-size:32px;min-inline-size:4.6rem;padding:0 11px;border:0;border-radius:7px;color:var(--wb-sub);background:transparent;cursor:pointer;white-space:nowrap;overflow:hidden;container:seg / inline-size;transition:background-color 140ms ease,color 140ms ease}
.mwb .mwb-segment[data-group=all]{--seg-tone:var(--wb-blue)}
.mwb .mwb-segment[data-group=online]{--seg-tone:var(--wb-good)}
.mwb .mwb-segment[data-group=fault]{--seg-tone:var(--wb-bad-mark)}
.mwb .mwb-segment[data-group=progress]{--seg-tone:var(--wb-warn)}
.mwb .mwb-segment[data-group=offline]{--seg-tone:var(--wb-idle)}
.mwb .mwb-segment[data-group=disabled]{--seg-tone:var(--wb-line)}
.mwb .mwb-segment[aria-pressed=true]{color:var(--wb-ink);font-weight:650;background:var(--wb-surface);box-shadow:inset 0 0 0 1px var(--wb-line-soft),inset 0 -2px 0 var(--seg-tone)}
.mwb .mwb-segment[data-zero=true]{opacity:.55}
.mwb .mwb-segment[data-zero=true][aria-pressed=true]{opacity:1}
.mwb .mwb-segment .mwb-num{min-inline-size:1ch;color:var(--wb-ink);font-size:13px;font-weight:650}
@media (hover:hover){.mwb .mwb-segment:not([aria-pressed=true]):hover{background:var(--wb-hover);opacity:1}}
@container seg (max-width:4.4rem){.mwb .mwb-seg-label{display:none}}
@media (prefers-reduced-motion:reduce){.mwb .mwb-skeleton-bar{animation:none;opacity:.4}.mwb .mwb-button,.mwb .mwb-segment,.mwb .mwb-server,.mwb .mwb-overlay,.mwb .mwb-drawer{transition:none;animation:none}}
.mwb .mwb-dot{display:inline-block;inline-size:7px;block-size:7px;flex:none;border-radius:100%;background:currentColor;color:var(--dsw-alias-state-idle-primary,var(--wb-sub))}
.mwb .mwb-dot[data-tone=online]{color:var(--wb-good)}
.mwb .mwb-dot[data-tone=fault]{color:var(--wb-bad-mark)}
.mwb .mwb-dot[data-tone=progress]{color:var(--wb-warn)}
.mwb .mwb-dot[data-tone=disabled]{border:1px solid currentColor;background:transparent}
.mwb .mwb-badge{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:999px;background:color-mix(in srgb,var(--wb-idle) 12%,transparent);font-size:12px;font-weight:600;white-space:nowrap;min-inline-size:0}
.mwb .mwb-badge[data-tone=online]{color:var(--wb-good);background:color-mix(in srgb,var(--wb-good) 14%,transparent)}
.mwb .mwb-badge[data-tone=fault]{color:var(--wb-bad);background:color-mix(in srgb,var(--wb-bad-mark) 14%,transparent)}
.mwb .mwb-badge[data-tone=progress]{color:var(--wb-warn-text);background:color-mix(in srgb,var(--wb-warn) 16%,transparent)}
.mwb .mwb-badge[data-tone=disabled]{color:var(--wb-sub);background:color-mix(in srgb,var(--wb-line) 16%,transparent)}
.mwb .mwb-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;align-items:start;min-inline-size:0}
.mwb .mwb-directory,.mwb .mwb-detail{min-inline-size:0}
.mwb .mwb-compare-tools{display:flex;align-items:flex-end;flex-wrap:wrap;gap:8px 10px;margin-block:10px 12px}
.mwb .mwb-compare-tools>:first-child{flex:1 1 11rem}
.mwb .mwb-compare-tools>:not(:first-child){flex:0 1 10rem}
.mwb .mwb-field{min-inline-size:0;display:grid;align-content:start;gap:4px;font-size:13px;font-weight:560}
.mwb .mwb-field :where(input,select,textarea){inline-size:100%;max-inline-size:100%;min-block-size:34px;padding:5px 10px;border:1px solid var(--wb-line-soft);border-radius:8px;background:var(--wb-surface);font-weight:400;transition:border-color 140ms ease}
.mwb .mwb-field :where(input,textarea)::placeholder{color:var(--wb-sub)}
.mwb .mwb-field :where(input[readonly],input:disabled,select:disabled,textarea:disabled){background:var(--wb-hover);color:var(--wb-sub)}
.mwb .mwb-field textarea{resize:vertical}
.mwb .mwb-list-tools{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:end;gap:8px;margin-block:6px 10px}
.mwb .mwb-list-tools .mwb-field{font-size:12px}
.mwb .mwb-list-tools .mwb-field :where(input,select){min-block-size:32px;padding-block:3px}
.mwb .mwb-list-tools .mwb-button{min-block-size:32px}
.mwb .mwb-server-list{list-style:none;margin:0;padding:0;display:grid;gap:2px}
.mwb .mwb-server{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr);align-items:start;gap:0 8px;padding:9px 10px 9px 12px;border-radius:9px;border:0;cursor:pointer;transition:background-color 120ms ease}
.mwb .mwb-server[data-locked=true]{cursor:default}
.mwb .mwb-server[data-selected=true]{background:color-mix(in srgb,var(--wb-blue) 9%,var(--wb-surface));box-shadow:inset 2px 0 var(--wb-blue)}
.mwb .mwb-server[data-selected=true] .mwb-row-open{color:var(--wb-blue)}
@media (hover:hover){.mwb .mwb-server:not([data-selected=true]):not([data-locked=true]):hover{background:var(--wb-hover)}}
.mwb .mwb-server-body{display:grid;gap:3px;min-inline-size:0}
.mwb .mwb-server-head{display:flex;align-items:center;gap:4px 10px;flex-wrap:wrap;min-inline-size:0}
.mwb .mwb-row-open{display:block;border:0;background:transparent;padding:0;color:var(--wb-ink);font-weight:640;font-size:14px;text-align:start;cursor:pointer;max-inline-size:100%;min-block-size:20px;overflow-wrap:anywhere}
.mwb .mwb-transport{font-size:11px;white-space:nowrap}
.mwb .mwb-server-spacer{flex:1 1 0}
.mwb .mwb-heartbeat{display:inline-flex;align-items:flex-end;gap:2px;flex:none;inline-size:calc(12 * 6px - 2px)}
.mwb .mwb-beat{display:block;inline-size:4px;block-size:14px;border-radius:1px;background:var(--wb-line-soft)}
.mwb .mwb-beat[data-tone=ok]{background:var(--wb-good)}
.mwb .mwb-beat[data-tone=fault]{background:var(--wb-bad-mark)}
.mwb .mwb-server-meta{display:flex;align-items:baseline;gap:3px 12px;flex-wrap:wrap;min-inline-size:0;font-size:12px;color:var(--wb-sub);padding-inline-end:5rem}
.mwb .mwb-server-meta .mwb-num{color:var(--wb-ink);font-weight:620}
.mwb .mwb-last-error{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:12px;color:var(--wb-bad)}
.mwb .mwb-server-actions{position:absolute;inset-inline-end:8px;inset-block-end:7px}
.mwb .mwb-row-clone{opacity:0;min-block-size:28px;padding:2px 8px}
.mwb .mwb-server:hover .mwb-row-clone,.mwb .mwb-server:focus-within .mwb-row-clone,.mwb .mwb-server[data-selected=true] .mwb-row-clone{opacity:1}
@media (hover:none){.mwb .mwb-row-clone{opacity:1}}
.mwb .mwb-empty{display:grid;gap:6px;justify-items:start;border:1px dashed var(--wb-line-soft);border-radius:10px;padding:18px 16px}
.mwb .mwb-skeleton{display:grid;gap:9px;margin-block:10px;min-inline-size:0}
.mwb .mwb-skeleton-row{display:flex;gap:10px;align-items:center;min-inline-size:0}
.mwb .mwb-skeleton-bar{display:block;inline-size:40%;block-size:10px;border-radius:6px;background:var(--dsw-alias-bg-skeleton,var(--wb-hover));animation:mwb-shimmer 1.2s ease-in-out infinite}
.mwb .mwb-skeleton-row .mwb-skeleton-bar:last-child{inline-size:55%}
@keyframes mwb-shimmer{50%{opacity:.4}}
.mwb .mwb-dashboard{display:grid;grid-template-rows:max-content max-content;gap:14px;align-content:start;min-inline-size:0}
.mwb .mwb-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border:1px solid var(--wb-line-soft);border-radius:12px;overflow:hidden;background:var(--wb-surface)}
.mwb .mwb-brick{display:grid;gap:2px;padding:12px 14px;border:0;border-inline-start:1px solid var(--wb-line-soft);border-block-start:1px solid var(--wb-line-soft);background:transparent;min-inline-size:0}
.mwb .mwb-brick:nth-child(3n+1){border-inline-start:0}
.mwb .mwb-brick:nth-child(-n+3){border-block-start:0}
.mwb .mwb-brick .mwb-dot{color:var(--cat)}
.mwb .mwb-brick-value{display:flex;align-items:center;gap:8px;font-size:22px;font-weight:700;letter-spacing:-.02em;line-height:1.2}
.mwb .mwb-bento{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;min-inline-size:0}
.mwb .mwb-card{display:grid;gap:8px;align-content:start;padding:14px 16px;border:1px solid var(--wb-line-soft);border-radius:12px;background:var(--wb-surface);min-inline-size:0}
.mwb .mwb-stats-card{grid-column:span 2}
.mwb .mwb-health{grid-column:span 2}
.mwb .mwb-conflicts{border-inline-start:3px solid var(--wb-warn)}
.mwb .mwb-rank{list-style:none;padding:0;display:grid;gap:10px}
.mwb .mwb-rank>li{display:grid;gap:5px;min-inline-size:0}
.mwb .mwb-rank-row{display:flex;align-items:baseline;gap:4px 9px;flex-wrap:wrap;min-inline-size:0}
.mwb .mwb-rank .mwb-dot{color:var(--cat)}
.mwb .mwb-rank-row .mwb-num{color:var(--wb-ink);font-weight:640}
.mwb .mwb-rank-bar{display:block;block-size:4px;border-radius:999px;background:var(--cat);min-inline-size:0}
.mwb .mwb-conflict-list{list-style:none;padding:0;display:grid;gap:6px}
.mwb .mwb-conflict-list>li{display:flex;align-items:baseline;gap:4px 9px;flex-wrap:wrap;min-inline-size:0}
.mwb .mwb-chips{display:flex;flex-wrap:wrap;gap:5px;min-inline-size:0}
.mwb .mwb-chip{display:inline-flex;align-items:center;border:1px solid color-mix(in srgb,var(--cat) 34%,transparent);border-radius:999px;padding:1px 9px;background:color-mix(in srgb,var(--cat) 12%,var(--wb-surface));font-size:12px;min-block-size:22px;cursor:pointer;color:var(--wb-ink)}
.mwb .mwb-chip[aria-pressed=true]{border-color:var(--cat);background:color-mix(in srgb,var(--cat) 24%,var(--wb-surface));font-weight:640}
.mwb .mwb-statusbar{display:flex;align-items:center;flex-wrap:wrap;gap:2px 14px;min-block-size:32px;margin-block-start:14px;padding-block:8px 0;border-block-start:1px solid var(--wb-line-soft);font-size:12px;color:var(--wb-sub);min-inline-size:0}
.mwb .mwb-status-item{display:inline-flex;align-items:center;gap:5px;min-inline-size:0}
.mwb .mwb-status-path{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-inline-size:40cqi;flex:0 1 auto}
.mwb .mwb-playground{margin-block:8px 2px;padding:10px 12px;border:1px solid var(--wb-line-soft);border-radius:10px;background:var(--wb-surface-2);display:grid;gap:8px;min-inline-size:0}
.mwb .mwb-play-fields{display:grid;gap:8px;min-inline-size:0}
.mwb .mwb-play-result{display:grid;gap:6px;min-inline-size:0}
.mwb .mwb-play-meta{display:flex;align-items:baseline;gap:4px 9px;flex-wrap:wrap;min-inline-size:0}
.mwb .mwb-play-result pre{white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-size:12px;border-block-start:1px solid var(--wb-line-soft);padding-block-start:8px}
.mwb .mwb-test-line{display:flex;align-items:baseline;gap:4px 10px;flex-wrap:wrap;padding:8px 0;border-block-start:1px solid var(--wb-line-soft);margin-block-start:8px;min-inline-size:0}
.mwb .mwb-io{display:grid;gap:10px;margin-block:0;padding:0;border:0;min-inline-size:0}
.mwb .mwb-io-row{display:flex;align-items:center;justify-content:flex-end;gap:6px 10px;flex-wrap:wrap;min-inline-size:0}
.mwb .mwb-io-result{display:flex;align-items:baseline;gap:4px 9px;flex-wrap:wrap;min-inline-size:0}
.mwb .mwb-io textarea{inline-size:100%;max-inline-size:100%;min-block-size:64px;padding:6px 10px;border:1px solid var(--wb-line-soft);border-radius:8px;background:var(--wb-surface);font-weight:400;resize:vertical}
.mwb .mwb-io-modes{display:flex;gap:4px 14px;flex-wrap:wrap}
.mwb .mwb-templates{display:grid;gap:8px;margin-block:0;padding:0;border:0;min-inline-size:0}
.mwb .mwb-template-list{list-style:none;padding:0;display:grid;gap:8px}
.mwb .mwb-template-list>li{display:grid;gap:2px;border:1px solid var(--wb-line-soft);border-radius:10px;padding:10px 12px;min-inline-size:0}
.mwb .mwb-tpl-label{font-weight:640}
.mwb .mwb-health{gap:10px}
.mwb .mwb-health-head{display:flex;align-items:center;justify-content:space-between;gap:6px 10px;flex-wrap:wrap;min-inline-size:0}
.mwb .mwb-health-settings{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 10px}
.mwb .mwb-health-log{list-style:none;padding:0;display:grid;gap:6px}
.mwb .mwb-health-log>li{display:flex;align-items:baseline;gap:4px 9px;flex-wrap:wrap;min-inline-size:0}
.mwb .mwb-health-log .mwb-dot{flex:none;inline-size:7px;block-size:7px;align-self:center}
.mwb .mwb-health-servers{list-style:none;padding:0;display:flex;gap:4px 14px;flex-wrap:wrap}
.mwb .mwb-tag-editor{display:grid;gap:8px;padding-block-start:10px;border-block-start:1px solid var(--wb-line-soft);margin-block-start:12px;min-inline-size:0}
.mwb .mwb-bulk-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:9px 12px;border:1px dashed color-mix(in srgb,var(--wb-blue) 45%,var(--wb-line));border-radius:10px;background:color-mix(in srgb,var(--wb-blue) 5%,var(--wb-surface));margin-block-end:8px}
.mwb .mwb-detail{border:1px solid var(--wb-line-soft);border-radius:12px;background:var(--wb-surface);min-block-size:100%}
.mwb .mwb-pane-head{padding:14px 16px 10px}
.mwb .mwb-pane-head>div:first-child{min-inline-size:0}
.mwb .mwb-pane-body{padding:14px 16px 18px;min-inline-size:0}
.mwb .mwb-lineup{display:flex;gap:6px 10px;align-items:center;flex-wrap:wrap;margin-block-start:6px}
.mwb .mwb-tabs{display:flex;flex-wrap:wrap;gap:0 2px;padding-inline:10px;border-block:1px solid var(--wb-line-soft);background:var(--wb-surface-2)}
.mwb .mwb-tab{min-block-size:36px;padding:6px 10px;border:0;border-block-end:2px solid transparent;background:transparent;color:var(--wb-sub);cursor:pointer;text-align:start;font-weight:560;transition:color 140ms ease,background-color 140ms ease}
.mwb .mwb-tab[aria-selected=true]{color:var(--wb-ink);border-block-end-color:var(--wb-blue);font-weight:660}
.mwb .mwb-tab:focus-visible{outline-offset:-2px}
.mwb .mwb-data,.mwb .mwb-meta-line{margin-block:10px;min-inline-size:0}
.mwb .mwb-data>div{display:grid;grid-template-columns:minmax(6rem, .44fr) minmax(0,1fr);padding:7px 0;gap:3px 10px;border-block-end:1px solid var(--wb-line-soft);min-inline-size:0}
.mwb .mwb-data dt,.mwb .mwb-meta-line dt{color:var(--wb-sub);font-size:13px}
.mwb .mwb-data dd{min-inline-size:0;font-weight:620;font-variant-numeric:tabular-nums}
.mwb .mwb-meta-line{display:flex;gap:5px 16px;flex-wrap:wrap}
.mwb .mwb-meta-line>div{display:flex;gap:4px 6px;align-items:baseline;flex-wrap:wrap}
.mwb .mwb-meta-line dd{font-weight:640}
.mwb .mwb-tool-list{list-style:none;padding:0;margin-block-start:10px;border-block-start:1px solid var(--wb-line-soft)}
.mwb .mwb-tool-list>li{border-block-end:1px solid var(--wb-line-soft);min-inline-size:0;padding:9px 0}
.mwb .mwb-history{list-style:none;padding:0;margin-block-start:9px;min-inline-size:0}
.mwb .mwb-history>li{position:relative;min-inline-size:0;padding:8px 0 8px 17px}
.mwb .mwb-history>li::before{content:'';position:absolute;inset-inline-start:5px;inset-block:0;inline-size:2px;background:var(--wb-line-soft)}
.mwb .mwb-history>li:last-child::before{inset-block-end:auto;block-size:16px}
.mwb .mwb-history>li::after{content:'';position:absolute;inset-inline-start:2px;inset-block-start:12px;inline-size:8px;block-size:8px;border-radius:100%;background:var(--wb-idle)}
.mwb .mwb-history>li[data-tone=online]::after{background:var(--wb-good)}
.mwb .mwb-history>li[data-tone=fault]::after{background:var(--wb-bad-mark)}
.mwb .mwb-tool-main{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:4px 8px}
.mwb .mwb-tool-name{font-size:13px;font-weight:620}
.mwb .mwb-tool-notes{margin-block-start:3px}
.mwb .mwb-tool-controls{display:flex;flex-wrap:wrap;gap:4px 9px;align-items:center;margin-block-start:5px}
.mwb .mwb-switch{inline-size:auto;display:inline-flex;align-items:center;gap:6px;min-block-size:32px;border:0;border-radius:8px;padding:3px 6px;background:transparent;font-size:12px;cursor:pointer;text-align:start}
.mwb .mwb-track{display:flex;align-items:center;flex:none;inline-size:29px;block-size:16px;border:1px solid var(--wb-line-soft);border-radius:100vw;padding:2px;background:var(--wb-hover)}
.mwb .mwb-track::before{content:'';inline-size:10px;block-size:10px;border-radius:100%;background:var(--wb-sub)}
.mwb .mwb-switch[aria-checked=true] .mwb-track{justify-content:flex-end;border-color:var(--wb-blue);background:var(--wb-blue)}
.mwb .mwb-switch[aria-checked=true] .mwb-track::before{background:var(--wb-on-blue)}
.mwb .mwb-schema,.mwb .mwb-confirm{margin-block:8px 2px;padding:10px 12px;border:1px solid var(--wb-line-soft);border-radius:10px;background:var(--wb-surface-2);display:grid;gap:6px;min-inline-size:0}
.mwb .mwb-confirm{border-inline-start:3px solid var(--wb-warn)}
.mwb .mwb-schema pre,.mwb .mwb-config-data pre{white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-size:12px}
.mwb .mwb-schema pre{border-block-start:1px solid var(--wb-line-soft);padding-block-start:8px}
.mwb .mwb-history-head{display:flex;align-items:baseline;gap:4px 9px;flex-wrap:wrap}
.mwb .mwb-history-head strong{min-inline-size:0}
.mwb .mwb-cred-summary{display:flex;gap:4px 9px;flex-wrap:wrap;list-style:none;padding:0}
.mwb .mwb-cred-summary>li{min-inline-size:0;overflow-wrap:anywhere}
.mwb .mwb-cred-summary code{font-size:12px}
.mwb .mwb-danger-zone{padding-block-start:10px;border-block-start:1px solid var(--wb-line-soft);margin-block-start:12px}
.mwb .mwb-form{display:grid;gap:12px;margin-block-start:8px;min-inline-size:0}
.mwb .mwb-form fieldset{padding:10px 0 0;margin:0;border:0;border-block-start:1px solid var(--wb-line-soft);min-inline-size:0}
.mwb .mwb-form legend{padding-inline-end:8px;font-weight:650}
.mwb .mwb-fields,.mwb .mwb-pair-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 10px;align-items:start}
.mwb .mwb-wide{grid-column:1/-1}
.mwb .mwb-check-field{display:flex;align-items:center;min-block-size:32px;gap:7px}
.mwb .mwb-check-field input{flex:none;inline-size:16px;block-size:16px;accent-color:var(--wb-blue);margin:0}
.mwb .mwb-pairs{list-style:none;padding:0;margin-block:5px 8px}
.mwb .mwb-pair-row{padding:7px 0;border-block-end:1px solid var(--wb-line-soft)}
.mwb .mwb-pair-state{font-size:13px;min-inline-size:0}
.mwb .mwb-form-actions{margin-block-start:2px;padding-block-start:10px;border-block-start:1px solid var(--wb-line-soft)}
.mwb .mwb-panel{display:grid;gap:10px}
.mwb .mwb-res-list,.mwb .mwb-reg-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.mwb .mwb-res-list>li,.mwb .mwb-reg-list>li{border:1px solid var(--wb-line-soft);border-radius:10px;padding:8px 10px;background:var(--wb-surface-2);display:grid;gap:4px;min-inline-size:0}
.mwb .mwb-res-row{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline;inline-size:100%;text-align:start;background:none;border:0;padding:4px 2px;border-radius:7px;cursor:pointer;color:inherit;font:inherit}
@media (hover:hover){.mwb .mwb-res-row:hover{background:var(--wb-hover)}}
.mwb .mwb-res-preview{border:1px solid var(--wb-line-soft);border-radius:9px;padding:10px 12px;margin-block-start:4px;background:var(--wb-surface);display:grid;gap:8px}
.mwb .mwb-res-preview fieldset{border:1px solid var(--wb-line-soft);border-radius:8px;padding:8px 10px;display:grid;gap:6px}
.mwb .mwb-res-preview pre{margin:0;white-space:pre-wrap;word-break:break-word;max-block-size:22rem;overflow-y:auto;font-size:12px}
.mwb .mwb-res-image{max-inline-size:100%;block-size:auto;border-radius:8px}
.mwb .mwb-prompt-message{display:grid;gap:3px;border-inline-start:2px solid var(--wb-line-soft);padding-inline-start:10px}
.mwb .mwb-log-console{list-style:none;margin:6px 0 0;padding:10px 12px;background:var(--wb-surface-2);border:1px solid var(--wb-line-soft);border-radius:10px;max-block-size:26rem;overflow-y:auto;display:grid;gap:4px;font-size:12px}
.mwb .mwb-log-console li{display:flex;flex-wrap:wrap;gap:2px 8px;align-items:baseline}
.mwb .mwb-log-console li[data-tone=fault]{color:var(--dsw-alias-danger-fg,#c44)}
.mwb .mwb-log-console li[data-tone=warn]{color:var(--dsw-alias-warning-fg,#c92)}
.mwb .mwb-log-data{word-break:break-all;white-space:pre-wrap;flex:1 1 auto}
.mwb .mwb-chart{display:flex;align-items:flex-end;justify-content:flex-start;gap:6px;block-size:7.5rem;padding:8px 6px 20px;border-block-end:1px solid var(--wb-line-soft)}
.mwb .mwb-chart-col{flex:1 1 0;max-inline-size:2.6rem;display:flex;flex-direction:column;justify-content:flex-end;gap:2px;block-size:100%;position:relative;min-inline-size:0}
.mwb .mwb-chart-bar{display:block;inline-size:100%;border-radius:3px 3px 0 0;background:var(--wb-blue)}
.mwb .mwb-chart-fail{background:var(--wb-bad-mark);margin-block-start:1px}
.mwb .mwb-chart-day{position:absolute;inset-block-end:-16px;inset-inline:0;text-align:center;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mwb .mwb-stats-card ul{list-style:none;margin:4px 0 0;padding:0;display:grid;gap:4px}
.mwb .mwb-stats-card li{display:flex;justify-content:space-between;gap:8px;font-size:12px;min-inline-size:0}
.mwb .mwb-stats-card li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mwb .mwb-reg-main{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline;min-inline-size:0}
.mwb .mwb-reg-main strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-inline-size:100%}
.mwb .mwb-overlay{position:fixed;inset:0;z-index:60;display:flex;justify-content:flex-end;background:color-mix(in srgb,var(--wb-ink) 28%,transparent);animation:mwb-fade 160ms ease-out}
.mwb .mwb-drawer{display:grid;grid-template-rows:auto minmax(0,1fr);inline-size:min(30rem,94vw);block-size:100%;background:var(--wb-surface);border-inline-start:1px solid var(--wb-line-soft);box-shadow:-12px 0 32px color-mix(in srgb,var(--wb-ink) 14%,transparent);animation:mwb-slide 220ms ease-out}
.mwb .mwb-drawer:focus-visible{outline-offset:-2px}
.mwb .mwb-drawer-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 10px 12px 16px;border-block-end:1px solid var(--wb-line-soft)}
.mwb .mwb-drawer-body{padding:16px;overflow-y:auto;display:grid;gap:12px;align-content:start;min-inline-size:0}
@keyframes mwb-fade{from{opacity:0}}
@keyframes mwb-slide{from{transform:translateX(24px);opacity:0}}
@container mwb (min-width:66rem){
 .mwb .mwb-grid[data-open=true]{grid-template-columns:minmax(0,.84fr) minmax(0,1.16fr);gap:20px}
 .mwb .mwb-grid[data-editing=true]{grid-template-columns:minmax(0,.8fr) minmax(0,1fr)}
 .mwb .mwb-grid[data-dash=true]{grid-template-columns:minmax(0,.78fr) minmax(0,1.22fr);gap:20px}
}
@container mwb (max-width:66rem){
 .mwb .mwb-bento{grid-template-columns:repeat(2,minmax(0,1fr))}
 .mwb .mwb-stats-card{grid-column:1/-1}
 .mwb .mwb-health{grid-column:span 1}
}
@container mwb (max-width:48rem){
 .mwb .mwb-shell[data-pane=directory] .mwb-detail,.mwb .mwb-shell[data-pane=detail] :is(.mwb-directory,.mwb-dashboard,.mwb-distribution,.mwb-header-add){display:none}
 .mwb .mwb-shell[data-pane=directory] .mwb-dashboard{order:-1}
 .mwb .mwb-shell[data-pane=directory] .mwb-bento{display:none}
 .mwb[data-scroll=y] .mwb-grid{display:flex;flex-direction:column;overflow-y:auto}
 .mwb[data-scroll=y] .mwb-grid>.mwb-directory,.mwb[data-scroll=y] .mwb-grid>.mwb-detail,.mwb[data-scroll=y] .mwb-grid>.mwb-dashboard{flex:none;overflow:visible;min-block-size:0}
 .mwb .mwb-grid{gap:0}
 .mwb .mwb-distribution{display:flex}
 .mwb .mwb-segment{flex:1 1 0%;min-inline-size:0}
 .mwb .mwb-list-tools{grid-template-columns:minmax(0,1fr) auto auto}
}
@container mwb (max-width:31rem){
 .mwb .mwb-fields,.mwb .mwb-pair-row{grid-template-columns:minmax(0,1fr)}
 .mwb .mwb-detail{border-inline:0;border-radius:0}
 .mwb .mwb-pane-head,.mwb .mwb-pane-body{padding-inline:4px}
 .mwb .mwb-compare-tools>:not(:first-child){flex:1 1 8rem}
 .mwb .mwb-data>div{grid-template-columns:minmax(0,1fr);gap:2px}
 .mwb .mwb-button{min-block-size:37px}
 .mwb .mwb-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
 .mwb .mwb-brick:nth-child(3n+1){border-inline-start:1px solid var(--wb-line-soft)}
 .mwb .mwb-brick:nth-child(2n+1){border-inline-start:0}
 .mwb .mwb-brick:nth-child(-n+3){border-block-start:1px solid var(--wb-line-soft)}
 .mwb .mwb-brick:nth-child(-n+2){border-block-start:0}
 .mwb .mwb-bento{grid-template-columns:minmax(0,1fr)}
 .mwb .mwb-server-meta{padding-inline-end:0}
 .mwb .mwb-server-actions{position:static;margin-block-start:4px}
}
@supports not (container-type:inline-size){
 @media (min-width:66rem){.mwb .mwb-grid[data-open=true]{grid-template-columns:minmax(0,.84fr) minmax(0,1.16fr)}.mwb .mwb-grid[data-dash=true]{grid-template-columns:minmax(0,.78fr) minmax(0,1.22fr)}}
 @media (max-width:48rem){
  .mwb .mwb-shell[data-pane=directory] .mwb-detail,.mwb .mwb-shell[data-pane=detail] :is(.mwb-directory,.mwb-dashboard,.mwb-distribution,.mwb-header-add){display:none}
  .mwb .mwb-shell[data-pane=directory] .mwb-dashboard{order:-1}
  .mwb .mwb-shell[data-pane=directory] .mwb-bento{display:none}
  .mwb .mwb-distribution{display:flex}.mwb .mwb-segment{flex:1 1 0%;min-inline-size:0}
 }
 @media (max-width:31rem){.mwb .mwb-fields,.mwb .mwb-pair-row,.mwb .mwb-data>div{grid-template-columns:minmax(0,1fr)}}
}`;
