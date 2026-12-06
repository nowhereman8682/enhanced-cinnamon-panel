// SPDX-License-Identifier: GPL-2.0-or-later
// Control-flow tests, not a Cinnamon compositor simulation.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const original = {
    'enabled-applets': ['panel1:left:0:menu@cinnamon.org:0', 'panel1:left:5:window-list@cinnamon.org:14'],
    'panels-height': ['1:24']
};
const applied = { 'enabled-applets': [original['enabled-applets'][0]], 'panels-height': ['1:32'] };
let state = {
    ...original,
    'enabled-applets': applied['enabled-applets'],
    'panels-height': ['1:32'],
    'panels-enabled': ['1:0:bottom'],
    'panels-autohide': ['1:false'],
    'enabled-extensions': []
};
let registered = [], timer = null, siblings = [], tracked = [], capture = null, focusCallback = null, idle = null;
class Actor {
    constructor(o = {}) {
        Object.assign(this, o);
        this.children = [];
        this.visible = true;
        this.clutter_text = {};
    }
    set_position(x, y) {
        this.x = x;
        this.y = y;
    }
    set_size(w, h) {
        this.width = w;
        this.height = h;
    }
    set_width(w) {
        this.width = w;
    }
    set_height(h) {
        this.height = h;
    }
    show() {
        this.visible = true;
    }
    hide() {
        this.visible = false;
    }
    destroy() {
        this.dead = true;
    }
    add_child(a) {
        this.children.push(a);
    }
    set_child(a) {
        this.children = [a];
    }
    set_child_above_sibling(a, b) {
        this.children = this.children.filter(x => x !== a);
        this.children.push(a);
    }
    queue_repaint() { }
    set_clip_to_allocation(v) {
        this.clipped = v;
    }
    add_style_class_name() { }
    connect(signal, fn) {
        (this.signals || (this.signals = {}))[signal] = fn;
    }
    set_style(s) {
        this.style = s;
    }
}
let ws = { list_windows: () => wins };
let wins = [];
let panel = {
    actor: new Actor(),
    _context_menu: {
        actor: new Actor(), length: 1,
        _signals: {
            records: [{ item: 'native-sibling', signal: 'destroy' }],
            disconnect(signal, item) {
                this.records = this.records.filter(r => r.item !== item || (signal && r.signal !== signal));
            }
        },
        addMenuItem(item) {
            this.item = item;
            this.length++;
            for (const signal of ['activate', 'active-changed', 'sensitive-changed', 'destroy'])
                this._signals.records.push({ item, signal });
            const destroy = item.destroy.bind(item);
            item.destroy = () => {
                destroy();
                this.length--;
                for (const signal of ['activate', 'active-changed', 'sensitive-changed'])
                    this._signals.disconnect(signal, item);
                // Model upstream #13956: the destroy record remains.
            };
        }
    }
};
Object.defineProperty(panel.actor, 'height', { get: () => Number(state['panels-height'][0].split(':')[1]) });
siblings = [panel._context_menu.actor, panel.actor];
let main = {
    isInteresting: () => true,
    uiGroup: {
        get_children: () => siblings.slice(),
        add_actor(a) {
            siblings.push(a);
        },
        set_child_below_sibling(a, b) {
            siblings.splice(siblings.indexOf(a), 1);
            siblings.splice(siblings.indexOf(b), 0, a);
        }
    },
    layoutManager: {
        monitors: [{ x: 0, y: 0, width: 1280, height: 720 }],
        addChrome(a, p) {
            registered.push({ a, p });
            siblings.push(a);
        },
        trackChrome(a, p) {
            tracked.push({ a, p });
        },
        untrackChrome(a) {
            tracked = tracked.filter(x => x.a !== a);
        },
        removeChrome(a) {
            registered = registered.filter(x => x.a !== a);
            siblings = siblings.filter(x => x !== a);
        },
        _chrome: { modifyActorParams(a, p) {
                Object.assign(registered.find(x => x.a === a).p, p);
            } }
    },
    panelManager: { getPanel: (monitor, position) => {
            assert.equal(monitor, 0);
            assert.equal(position, 1);
            panel.panelId = Number(state['panels-enabled'][0].split(':')[0]);
            return panel;
        } }
};
let settings = {
    get_boolean: k => !!state[k],
    get_strv: k => state[k],
    set_strv: (k, v) => {
        state[k] = v;
        return true;
    }
};
let schema = JSON.parse(fs.readFileSync(__dirname + '/../extension/settings-schema.json', 'utf8'));
let nativeActor = new Actor();
let boundDomain = null;
let translations = {};
let imports = {
    gettext: {
        bindtextdomain: (domain, path) => { boundDomain = [domain, path]; },
        dgettext: (domain, message) => { assert.equal(domain, 'enhanced-panel@nowhereman8682'); return translations[message] || message; }
    },
    gi: {
        St: {
            Align: { START: 0, MIDDLE: 1, END: 2 },
            Side: { BOTTOM: 7 },
            Widget: Actor,
            BoxLayout: Actor,
            Bin: Actor,
            Button: Actor,
            Icon: Actor,
            Label: Actor,
            DrawingArea: Actor
        },
        Clutter: {
            EventType: { BUTTON_PRESS: 1, KEY_PRESS: 2 },
            KEY_Escape: 27,
            EVENT_PROPAGATE: false,
            EVENT_STOP: true,
            FixedLayout: class {
            },
            ActorAlign: { START: 0, CENTER: 1, END: 2, FILL: 3 }
        },
        Cinnamon: { WindowTracker: { get_default: () => ({ get_window_app: () => null }) } },
        Meta: {},
        Pango: { EllipsizeMode: { END: 0 } },
        GLib: {
            get_home_dir: () => '/mock-home',
            getenv: () => 'x11',
            build_filenamev: a => a.join('/'),
            get_user_config_dir: () => '/mock',
            file_get_contents: () => [true, JSON.stringify({ original, applied, configs: [] })]
        }
    },
    ui: {
        main,
        appletManager: { getAppletDefinition: () => ({ applet: { actor: nativeActor } }) },
        settings: { ExtensionSettings: class {
                constructor(target) {
                    this.target = target;
                }
                bind(k, p) {
                    this.target[p] = schema[k].default;
                }
                finalize() { }
            } },
        popupMenu: {
            PopupMenuItem: Actor,
            PopupSubMenuMenuItem: class extends Actor {
                constructor(label) {
                    super();
                    this.label = label;
                    this.menu = { items: [], addMenuItem(i) {
                            this.items.push(i);
                        } };
                }
            },
            PopupMenu: class {
                constructor(actor, side) {
                    assert.equal(arguments.length, 2);
                    assert.equal(side, 7);
                    this.actor = new Actor();
                    this.items = [];
                    this.isOpen = false;
                }
                addMenuItem(i) {
                    this.items.push(i);
                }
                shiftToPosition(x) {
                    this.x = x;
                }
                open() {
                    this.isOpen = true;
                }
                close() {
                    this.isOpen = false;
                }
                destroy() {
                    assert(!this.isOpen);
                    this.actor.destroy();
                }
            },
            PopupMenuManager: class {
                addMenu() { }
            }
        }
    },
    misc: { util: { spawn() { } } },
    mainloop: {
        timeout_add: (ms, fn) => {
            timer = fn;
            return 1;
        },
        idle_add: fn => {
            assert.equal(idle, null);
            idle = fn;
            return 3;
        },
        source_remove: id => {
            if (id === 3)
                idle = null;
            else
                timer = null;
        }
    },
    byteArray: { toString: x => x }
};
let context = vm.createContext({
    imports,
    global: {
        stage: {
            connect(_s, cb) {
                capture = cb;
                return 1;
            },
            disconnect() {
                capture = null;
            }
        },
        settings,
        ui_scale: 1,
        workspace_manager: { get_active_workspace: () => ws },
        display: {
            focus_window: null,
            connect(signal, fn) {
                assert.equal(signal, "notify::focus-window");
                focusCallback = fn;
                return 2;
            },
            disconnect() {
                focusCallback = null;
            }
        },
        logError: e => {
            throw e;
        }
    }
});
let run = s => vm.runInContext(s, context);
run(fs.readFileSync(__dirname + '/../extension/extension.js', 'utf8'));
run('enable()');
let reserve = registered[0], frame = registered[1];
assert.equal(reserve.p.affectsStruts, false);
assert.equal(frame.a.visible, false);
let w = {
    get_maximized: () => 0,
    get_stable_sequence: () => 1,
    get_title: () => 'Brave',
    minimized: false,
    is_skip_taskbar: () => false,
    is_on_all_workspaces: () => false,
    get_workspace: () => ws
};
wins = [w];
assert.equal(timer(), true);
assert.equal(reserve.a.y, 668);
assert.equal(reserve.a.height, 52);
assert.equal(frame.p.affectsInputRegion, false);
assert.equal(tracked.length, 1);
assert.equal(frame.a.height, 28);
assert.equal(reserve.p.affectsStruts, true);
assert.equal(reserve.p.affectsInputRegion, false);
assert.equal(frame.a.visible, true);
assert(siblings.indexOf(frame.a) < siblings.indexOf(panel._context_menu.actor));
assert(siblings.indexOf(frame.a) < siblings.indexOf(panel.actor));
assert.equal(run('instance.rail.y'), 8);
w.minimized = true;
timer();
assert.equal(frame.a.visible, true);
run('instance.appearance="floating"');
timer();
assert.equal(run('instance.rail.visible'), false);
run('instance.appearance="classic"');
timer();
assert.equal(run('instance.rail.y'), 0);
assert.equal(run('instance.rail.visible'), true);
run('instance.appearance="raised";instance.allowOverlap=false;instance.customGeometry=true;instance.elevation=10;instance.upperHeight=34');
timer();
assert.equal(run('instance.rail.y'), 10);
assert.equal(reserve.a.height, 66);
run("instance.allowOverlap=true;instance.overlapDepth=16");
timer();
assert.equal(reserve.a.height, 50);
wins = [];
timer();
assert.equal(frame.a.visible, false);
assert.equal(reserve.p.affectsStruts, false);
run('instance.visibility="always"');
timer();
assert.equal(frame.a.visible, true);
assert.equal(reserve.p.affectsStruts, true);
run('instance.visibility="hidden"');
timer();
assert.equal(frame.a.visible, false);
assert.equal(reserve.p.affectsStruts, false);
assert.equal(JSON.stringify(state['enabled-applets']), JSON.stringify(applied['enabled-applets']));
run('disable()');
assert.equal(registered.length, 0);
assert.equal(tracked.length, 0);
assert(panel._context_menu.item.dead);
assert.equal(timer, null);
assert.equal(JSON.stringify(state['enabled-applets']), JSON.stringify(applied['enabled-applets']));
assert.equal(JSON.stringify(state['panels-height']), JSON.stringify(applied['panels-height']));
console.log('PASS: empty/occupied, minimize, visibility modes, style presets, custom elevation, geometry, sibling stacking, overlap geometry, input tracking, cleanup and restoration (mocked)');
assert.equal(run("buttonBackground('raised',false,true,true,100,100,100)"), 'rgba(81,89,96,1)');
assert.equal(run("buttonBackground('raised',true,true,true,100,100,100)"), 'rgba(72,116,119,1)');
assert.equal(run("buttonBackground('raised',false,true,false,100,65,100)"), 'rgba(53,58,64,0.65)');
assert.equal(run("buttonBackground('minimal',false,false,true,100,100,100)"), 'rgba(53,58,64,0)');
assert.equal(run("buttonBackground('raised',true,false,true,100,100,70)"), 'rgba(52,91,94,0.7)');
state['enabled-applets'] = ['panel1:left:0:menu@cinnamon.org:0', 'panel1:right:0:panel-launchers@cinnamon.org:13'];
state['panels-height'] = ['1:22'];
let saved = JSON.stringify(state);
wins = [w];
run('enable()');
assert.equal(reserve.p.affectsInputRegion, false);
assert.equal(JSON.stringify(state), saved);
state['panel-edit-mode'] = true;
timer();
assert.equal(run('instance.frame.visible'), false);
state['panel-edit-mode'] = false;
timer();
assert.equal(run('instance.frame.visible'), true);
delete state['panel-edit-mode'];
run('disable();enable();disable()');
assert.equal(JSON.stringify(state), saved);
console.log('PASS: customized applets and height preserved across enable/disable/re-enable; edit mode hides taskbar (mocked)');
wins = [w];
run('enable();instance.openMenu(instance.items[0],null,900)');
assert.equal(run('instance.menu'), null);
run('instance.openMenu(instance.items[0],global.workspace_manager.get_active_workspace().list_windows()[0],900)');
assert.equal(run('instance.menu.x'), 900);
let outside = { get_parent: () => null };
capture(null, { type: () => 1, get_source: () => outside });
assert.equal(run('instance.menu'), null);
run('instance.openMenu(instance.items[0],global.workspace_manager.get_active_workspace().list_windows()[0],900)');
capture(null, { type: () => 2, get_key_symbol: () => 27 });
assert.equal(run('instance.menu'), null);
run('disable()');
assert.equal(capture, null);
console.log('PASS: application popup anchor, outside-click, Escape, capture cleanup (mocked)');
// Geometry and paint-order tests; no compositor is available here.
let g = run('folderGeometry(130,26,1,14,8,4)');
assert.equal(g.s, 14);
assert.equal(g.v, 8);
assert.equal(g.spacing, 4);
assert.equal(g.w - 130, 24);
let narrow = run('folderGeometry(8,24,1,26,24,12)');
assert(narrow.body >= 1 && narrow.s >= 0 && narrow.v <= 22);
let calls = [];
let cr = {};
for (let name of ['moveTo', 'curveTo', 'lineTo', 'closePath'])
    cr[name] = (...args) => calls.push([name, ...args]);
context.cr = cr;
run('folderPath(cr,folderGeometry(130,26,1,14,8,4))');
assert.equal(calls.filter(a => a[0] === 'curveTo').length, 4);
assert.equal(calls[1][3], 14);
assert.equal(calls[1][5], 14);
assert.equal(calls[2][1], 14);
assert.equal(JSON.stringify(run('folderRank([1,2,3],[3,1],true)')), '[2,3,1]');
assert.equal(JSON.stringify(run('folderRank([1,2,3],[3,1],false)')), '[1,2,3]');
assert.equal(JSON.stringify(run('folderColor("#DFCA98",[0,0,0,1])')), JSON.stringify([223 / 255, 202 / 255, 152 / 255, 1]));
let w2 = { ...w, get_stable_sequence: () => 2, get_title: () => 'Terminal' };
wins = [w, w2];
run('enable();instance.appearance="manila"');
timer();
assert.equal(run('instance.folderItems.length'), 2);
assert.equal(tracked.length, 2);
let pos = run('instance.items.map(a=>a.x).join(",")');
context.global.display.focus_window = w2;
timer();
assert.equal(run('instance.folderLayer.children.slice(-1)[0]===instance.folderItems[1].draw'), true);
context.global.display.focus_window = w;
timer();
assert.equal(run('instance.folderLayer.children.slice(-1)[0]===instance.folderItems[0].draw'), true);
assert.equal(run('instance.items.map(a=>a.x).join(",")'), pos);
assert.equal(run('instance.items.length'), 2);
run('instance.appearance="raised"');
timer();
assert.equal(run('instance.folderItems.length'), 0);
assert.equal(tracked.length, 2);
run('disable()');
assert.equal(tracked.length, 0);
assert.equal(registered.length, 0);
console.log('PASS: folder geometry, vertical tangents, narrow width clamping, color parsing, MRU ordering, fixed positions, style switch and cleanup (mocked)');
// Exercise repaint callback with a recording Cairo context, including disposal.
wins = [w];
run('enable();instance.appearance="manila"');
timer();
let drawing = run('instance.folderItems[0].draw');
let paintCalls = [];
let paintContext = {};
for (let key of [
    'moveTo',
    'curveTo',
    'lineTo',
    'closePath',
    'setSourceRGBA',
    'fill',
    'fillPreserve',
    'setLineWidth',
    'stroke',
    '$dispose'
])
    paintContext[key] = (...args) => paintCalls.push([key, ...args]);
drawing.get_context = () => paintContext;
drawing.signals.repaint(drawing);
assert(paintCalls.some(a => a[0] === 'stroke'));
assert.equal(paintCalls.slice(-1)[0][0], '$dispose');
run('disable()');
console.log('PASS: repaint callback, border and Cairo context disposal (mocked)');
// Left alignment defaults for taskbar button content, including Manila style.
wins = [w];
run('enable();instance.appearance="manila"');
timer();
let content = run('instance.items[0].children[0]');
assert.equal(run('instance.items[0].x_align'), 0);
assert.equal(content.x_expand, false);
assert.equal(content.children[1].x_align, 0);
run('disable()');
console.log('PASS: left-aligned button content defaults (mocked)');
wins = [w, w2];
run('enable();instance.appearance="manila"');
timer();
assert.equal(run('instance.folderDynamic'), false);
for (let [mode, a] of [['left', 0], ['center', 1], ['right', 2]]) {
    run(`instance.contentAlignment="${mode}"`);
    timer();
    assert.equal(run('instance.items[0].x_align'), a);
}
assert.equal(run('folderHeight(26,1,true,true,false,2,3)'), 28);
assert.equal(run('folderHeight(26,1,true,false,false,2,3)'), 23);
assert.equal(run('folderHeight(26,1,false,true,false,2,3)'), 26);
w.minimized = false;
w2.minimized = false;
let before = run('instance.reserve.height');
run('instance.folderDynamic=true;instance.folderRecent=0');
context.global.display.focus_window = w2;
timer();
assert.equal(run('instance.items[1].y'), -2);
assert.equal(run('instance.items[0].y'), 3);
assert.equal(run('instance.reserve.height'), before);
run('disable()');
console.log('PASS: selectable alignment, optional height tiers and fixed reservation (mocked)');
// Focus notifications must update the active folder without invoking the timer.
wins = [w, w2];
w.minimized = false;
w2.minimized = false;
context.global.display.focus_window = w;
run('enable();instance.appearance="manila";instance.folderDynamic=true;instance.folderRecent=0');
timer();
let reserved = run('instance.reserve.height'), positions = run('instance.items.map(a=>a.x).join(",")');
assert.equal(run('instance.items[0].y'), -2);
context.global.display.focus_window = w2;
focusCallback();
assert(idle);
let pending = idle;
focusCallback();
assert.equal(idle, pending);
assert.equal(run('instance.items[1].y'), 3);
idle = null;
assert.equal(pending(), false);
assert.equal(run('instance.items[1].y'), -2);
assert.equal(run('instance.items[0].y'), 3);
assert.equal(run('instance.folderLayer.children.slice(-1)[0]===instance.folderItems[1].draw'), true);
assert.equal(run('instance.reserve.height'), reserved);
assert.equal(run('instance.items.map(a=>a.x).join(",")'), positions);
let actorBefore = run('instance.items[1]');
timer();
assert.equal(run('instance.items[1]'), actorBefore);
// Multiple focus changes before idle use the final actual focus and remember MRU.
context.global.display.focus_window = w;
focusCallback();
context.global.display.focus_window = w2;
focusCallback();
pending = idle;
idle = null;
pending();
assert.equal(run('instance.items[1].y'), -2);
context.global.display.focus_window = w;
focusCallback();
assert(idle);
run('disable()');
assert.equal(idle, null);
assert.equal(focusCallback, null);
assert.equal(timer, null);
console.log('PASS: focus-triggered refresh, idle coalescing, unchanged positions/reservation, no redundant poll rebuild and pending callback cleanup (mocked)');
// Native applets remain configured and are restored on hidden/disabled/error states.
state['enabled-applets'] = [...original['enabled-applets']];
wins = [w];
nativeActor.show();
let nativeSaved = JSON.stringify(state['enabled-applets']);
run('enable()');
assert.equal(nativeActor.visible, false);
run('instance.visibility="hidden"');
timer();
assert.equal(nativeActor.visible, true);
run('instance.visibility="always"');
timer();
assert.equal(nativeActor.visible, false);
state['panels-enabled'] = ['1:0:top'];
timer();
assert.equal(nativeActor.visible, true);
state['panels-enabled'] = ['1:0:bottom'];
timer();
assert.equal(nativeActor.visible, false);
run('disable()');
assert.equal(nativeActor.visible, true);
assert.equal(JSON.stringify(state['enabled-applets']), nativeSaved);
state['panels-enabled'] = ['7:0:bottom'];
state['panels-autohide'] = ['7:false'];
state['enabled-applets'] = ['panel7:left:5:window-list@cinnamon.org:14'];
run('enable()');
assert.equal(nativeActor.visible, false);
run('disable()');
assert.equal(nativeActor.visible, true);
state['panels-enabled'] = ['7:0:top'];
assert.throws(() => run('enable()'));
assert.equal(nativeActor.visible, true);
state['panels-enabled'] = ['7:0:bottom'];
run('enable()');
run('instance.tick=()=>{throw Error("mock failure")}');
assert.throws(() => timer());
assert.equal(nativeActor.visible, true);
run('disable()');
console.log('PASS: reversible native actor visibility, unchanged settings, dynamic panel ID and unsupported configurations (mocked)');
// Translation domain and English fallback, without a live catalog.
run('init()');
assert.deepEqual(boundDomain, ['enhanced-panel@nowhereman8682', '/mock-home/.local/share/locale']);
assert.equal(run("_('Activate')"), 'Activate');
translations.Activate = 'Translated activation';
assert.equal(run("_('Activate')"), 'Translated activation');
delete translations.Activate;
// An already hidden native actor must not become visible on disable.
nativeActor.hide();
run('enable();disable()');
assert.equal(nativeActor.visible, false);
nativeActor.show();
// Repeated lifecycle transitions release all mock chrome resources.
for (let i = 0; i < 10; i++) {
    run('enable();disable()');
    assert.equal(nativeActor.visible, true);
    assert.equal(registered.length, 0);
    assert.equal(tracked.length, 0);
    assert.equal(timer, null);
    assert.equal(focusCallback, null);
}
console.log('PASS: translation domain, English fallback, actor ownership and repeated cleanup (mocked)');
state['enabled-extensions'] = ['enhanced-panel@local'];
assert.throws(() => run('enable()'), /Disable the old/);
assert.equal(nativeActor.visible, true);
assert.equal(registered.length, 0);
state['enabled-extensions'] = [];
run('enable()');
assert.equal(nativeActor.visible, false);
state['enabled-extensions'] = ['!enhanced-panel@local'];
timer();
assert.equal(nativeActor.visible, true);
run('disable()');
state['enabled-extensions'] = [];
console.log('PASS: legacy UUID collision guard (mocked)');

// Model the persistent parent-menu retention path from Cinnamon #13956.
const parentMenu = panel._context_menu;
assert.equal(parentMenu._signals.records.length, 1);
for (let i = 0; i < 100; i++) {
    run('enable()');
    assert.equal(parentMenu.length, 2);
    assert.equal(parentMenu._signals.records.length, 5);
    const stopped = run('instance');
    run('disable()');
    assert.equal(parentMenu.length, 1);
    assert.deepEqual(parentMenu._signals.records, [{item: 'native-sibling', signal: 'destroy'}]);
    assert.equal(stopped.bar, null);
    assert.equal(stopped.folderLayer, null);
    assert.equal(stopped.workspace, null);
    assert.equal(registered.length, 0);
    assert.equal(tracked.length, 0);
    assert.equal(capture, null);
    assert.equal(timer, null);
}
const insert = parentMenu.addMenuItem;
parentMenu.addMenuItem = function(item) {
    insert.call(this, item);
    throw Error('insertion failure');
};
assert.throws(() => run('enable()'), /insertion failure/);
parentMenu.addMenuItem = insert;
assert.equal(parentMenu.length, 1);
assert.equal(parentMenu._signals.records.length, 1);
assert.equal(registered.length, 0);
assert.equal(nativeActor.visible, true);
console.log('PASS: 100 menu lifecycle cycles, sibling signal preservation and partial insertion failure (mocked)');
