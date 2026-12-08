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
        for (const child of this.children.slice()) child.destroy();
        if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this);
        this.parent = null;
    }
    add_child(a) {
        this.children.push(a);
        a.parent = this;
    }
    get_parent() { return this.parent || null; }
    get_previous_sibling() { return this.parent ? this.parent.children[this.parent.children.indexOf(this) - 1] : null; }
    insert_child_below(a, b) { this.children.splice(this.children.indexOf(b), 0, a); a.parent = this; }
    set_child_below_sibling(a, b) { this.children = this.children.filter(x => x !== a); this.insert_child_below(a, b); }
    set_child(a) {
        this.children = [a]; a.parent = this;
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
let editCallback = null;
let settings = {
    connect: (signal, cb) => { assert.equal(signal, 'changed::panel-edit-mode'); editCallback = cb; return 7; },
    disconnect: id => { assert.equal(id, 7); editCallback = null; },
    get_boolean: k => !!state[k],
    get_strv: k => state[k],
    set_strv: (k, v) => {
        state[k] = v;
        return true;
    }
};
let schema = JSON.parse(fs.readFileSync(__dirname + '/../extension/settings-schema.json', 'utf8'));
let useOldDefaults = true;
const oldDefaults = {appearance:'raised','button-width':130,'rail-opacity':95,'icon-size':20,'overlap-depth':8,'folder-dynamic':false,'folder-rise':2,'folder-reduction':3,'folder-recent':2};
let nativeActor = new Actor();
let nativeZone = new Actor(); nativeZone.add_child(nativeActor);
let pinned = [], separatePins = [], launches = [], available = ['nemo.desktop', 'firefox.desktop', 'org.gnome.Terminal.desktop'];
let separateActor = new Actor(); nativeZone.add_child(separateActor);
let groupedApplet = { actor: nativeActor, settings: {getValue: () => pinned}, getPanelIconSize: () => 22 };
let separateApplet = { actor: separateActor, settings: {getValue: () => separatePins} };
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
            IconType: { FULLCOLOR: 1 },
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
        Gio: { file_new_for_path: () => ({query_exists: () => false}) },
        Cinnamon: { AppSystem: {get_default: () => ({lookup_app: id => available.includes(id) ? {get_name: () => id, create_icon_texture: size => new Actor({id, size}), open_new_window: () => launches.push(id)} : null})}, WindowTracker: { get_default: () => ({ get_window_app: () => null }) } },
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
        extension: {},
        appletManager: { getAppletDefinition: ({real_uuid}) => ({ applet: real_uuid === 'grouped-window-list@cinnamon.org' ? groupedApplet : real_uuid === 'panel-launchers@cinnamon.org' ? separateApplet : { actor: nativeActor } }) },
        tooltips: { PanelItemTooltip: class { constructor(item, name) { item.actor.tooltip = name; } } },
        settings: { ExtensionSettings: class {
                constructor(target) {
                    this.target = target;
                }
                bind(k, p) {
                    this.target[p] = useOldDefaults && Object.prototype.hasOwnProperty.call(oldDefaults,k) ? oldDefaults[k] : schema[k].default;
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
run('instance.visibility="automatic"');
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
// A pending focus idle must be cancelled, and all chrome removed during edit.
focusCallback(); assert(idle);
state['panel-edit-mode'] = true; editCallback();
assert.equal(run('instance.frame'), null);
assert.equal(registered.length, 0); assert.equal(tracked.length, 0);
assert.equal(timer, null); assert.equal(idle, null);
assert.equal(focusCallback, null); assert.equal(capture, null);
assert.equal(panel._context_menu.length, 1);
// Simulate a user moving an applet while ECP is suspended.
state['enabled-applets'][0] = 'panel1:right:2:menu@cinnamon.org:0';
let moved = JSON.stringify(state['enabled-applets']);
state['panel-edit-mode'] = false; editCallback(); assert(idle);
let resume = idle; idle = null; resume();
assert.equal(run('instance.frame.visible'), true);
assert.equal(JSON.stringify(state['enabled-applets']), moved);
state['enabled-applets'][0] = 'panel1:left:0:menu@cinnamon.org:0';
// Rapid re-entry cancels resume; disabling while suspended removes observer.
state['panel-edit-mode'] = true; editCallback();
state['panel-edit-mode'] = false; editCallback(); assert(idle);
state['panel-edit-mode'] = true; editCallback(); assert.equal(idle, null);
run('disable()'); assert.equal(editCallback, null);
// Enabling during edit mode must never create runtime actors.
run('enable()'); assert.equal(registered.length, 0); assert.equal(timer, null);
state['panel-edit-mode'] = false; editCallback(); assert(idle);
run('disable()'); assert.equal(idle, null); assert.equal(registered.length, 0);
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
run('instance.visibility="automatic"');
wins = []; timer();
assert.equal(nativeActor.visible, true);
wins = [w];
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

// Default clean profile: native pinned applications are mirrored without writes.
state['enabled-applets'] = ['panel7:left:2:grouped-window-list@cinnamon.org:2'];
const groupedSaved = JSON.stringify(state['enabled-applets']);
pinned = ['nemo.desktop', 'firefox.desktop', 'org.gnome.Terminal.desktop', 'firefox.desktop', 'missing.desktop'];
wins = [w];
run('enable()');
const strip = () => run('Array.from(instance.launcherStrips.values())[0]?.actor');
const ids = () => strip().children.map(b => b.children[0].id);
assert.deepEqual(Array.from(ids()), available);
assert.equal(nativeActor.visible, false);
assert.equal(strip().get_parent(), nativeZone);
assert.equal(nativeActor.get_previous_sibling(), strip());
strip().children[1].signals.clicked();
assert.deepEqual(launches, ['firefox.desktop']);
let oldStrip = strip(); timer(); assert.equal(strip(), oldStrip);
pinned = ['org.gnome.Terminal.desktop', 'nemo.desktop']; timer();
assert(oldStrip.dead); assert.deepEqual(Array.from(ids()), pinned);
state['enabled-applets'].push('panel7:left:1:panel-launchers@cinnamon.org:3');
separatePins = ['nemo.desktop']; timer();
assert.deepEqual(Array.from(ids()), ['org.gnome.Terminal.desktop']);
assert.equal(separateActor.visible, true);
state['panel-edit-mode'] = true; editCallback();
assert.equal(strip(), undefined); assert.equal(nativeActor.visible, true);
state['panel-edit-mode'] = false; editCallback(); { const fn = idle; idle = null; fn(); } assert(strip());
pinned = []; timer(); assert.equal(strip(), undefined);
pinned = ['missing.desktop']; timer(); assert.equal(strip(), undefined);
pinned = ['firefox.desktop']; timer(); assert(strip());
wins = []; timer(); assert.equal(strip(), undefined); assert.equal(nativeActor.visible, true);
wins = [w]; timer(); assert(strip());
run('disable()'); assert.equal(nativeActor.visible, true); assert.equal(nativeZone.children.length, 2);
state['enabled-applets'] = JSON.parse(groupedSaved);
for (let i = 0; i < 100; i++) {
    run('enable()'); assert(strip()); run('disable()');
    assert.equal(nativeZone.children.length, 2); assert.equal(nativeActor.visible, true); assert.equal(editCallback, null);
}
const insertLauncher = nativeZone.insert_child_below;
nativeZone.insert_child_below = function(a,b) { insertLauncher.call(this,a,b); throw Error('launcher insertion failure'); };
assert.throws(() => run('enable()'), /launcher insertion failure/);
nativeZone.insert_child_below = insertLauncher;
assert.equal(nativeZone.children.length, 2); assert.equal(nativeActor.visible, true);
assert.equal(JSON.stringify(state['enabled-applets']), groupedSaved);
console.log('PASS: pinned launcher order, live updates, duplicates, missing apps, edit mode, 100 cycles and insertion failure (mocked)');
// Verify the exact one-setting migration, including boundary values.
assert.deepEqual(Object.values(schema.visibility.options), ['automatic', 'always']);
const oldData = JSON.parse(JSON.stringify(schema));
for (const item of Object.values(oldData)) if ('default' in item) item.value = item.default;
context.migrationSchema = schema;
delete oldData['group-alignment'];
oldData.__md5__ = '3540cb2f91b8153d175c841d4a7e8fdf';
oldData.visibility.options['Always hidden'] = 'hidden'; oldData.visibility.value = 'hidden';
oldData['upper-height'].value = 48; oldData.spacing.value = 0;
context.migrationData = oldData;
assert.equal(run('migrateVisibility(migrationData, migrationSchema)'), true);
assert.equal(oldData.visibility.value, 'automatic'); assert.equal(oldData['upper-height'].value, 48); assert.equal(oldData.spacing.value, 0);
assert.equal(run('migrateVisibility(migrationData, migrationSchema)'), false);
assert.throws(() => run('migrateVisibility({__md5__: "unknown"})'));
console.log('PASS: obsolete visibility migration and numeric boundary preservation (mocked)');
// Exercise the migration file adapter with an ETag and a retained backup.
const template = fs.readFileSync(__dirname + '/../extension/settings-schema.json', 'utf8');
const oldFileData = JSON.parse(JSON.stringify(schema));
for (const item of Object.values(oldFileData)) if ('default' in item) item.value = item.default;
delete oldFileData['group-alignment'];
oldFileData.__md5__ = '3540cb2f91b8153d175c841d4a7e8fdf';
oldFileData.visibility.options['Always hidden'] = 'hidden'; oldFileData.visibility.value = 'hidden';
oldFileData['folder-gap'].value = 0; oldFileData['rail-opacity'].value = 100;
let currentFile = JSON.stringify(oldFileData), savedFile = null, writes = 0, simulateSymlink = false;
let fileMock = {
    query_exists: () => true,
    query_info: () => ({get_is_symlink: () => simulateSymlink, get_file_type: () => 1}),
    load_contents: () => [true, currentFile, 'expected-etag'],
    replace_contents: (raw, etag, backup, flags) => {
        assert.equal(etag, 'expected-etag'); assert.equal(backup, true); assert.equal(flags, 1);
        savedFile = currentFile; currentFile = raw; writes++; return [true, 'new-etag'];
    }
};
imports.gi.Gio = imports.gi.Gio || {};
Object.assign(imports.gi.Gio, {file_new_for_path: () => fileMock, FileQueryInfoFlags: {NOFOLLOW_SYMLINKS: 1}, FileType: {REGULAR: 1}, FileCreateFlags: {PRIVATE: 1}});
imports.gi.Cinnamon.get_file_contents_utf8_sync = () => template;
imports.ui.extension = imports.ui.extension || {};
// The extension module was imported before the test; initialize the stub in place.
context.global.get_md5_for_string = text => require('crypto').createHash('md5').update(text).digest('hex');
imports.byteArray.fromString = text => text;
imports.ui.extension.getExtension = () => ({dir: {get_child: name => ({get_path: () => name, query_exists: () => false})}});
run('prepareVisibilitySettings()');
assert.equal(writes, 1);
assert.equal(JSON.parse(savedFile).visibility.value, 'hidden');
assert.equal(JSON.parse(currentFile).visibility.value, 'automatic');
assert.equal(JSON.parse(currentFile)['folder-gap'].value, 0);
assert.equal(JSON.parse(currentFile)['rail-opacity'].value, 100);
run('prepareVisibilitySettings()'); assert.equal(writes, 1);
simulateSymlink = true; assert.throws(() => run('prepareVisibilitySettings()'), /Unsafe/); assert.equal(writes, 1);
console.log('PASS: settings file migration, ETag, backup, idempotence and unsafe file rejection (mocked)');

// Exercise actual new defaults, then every style and group position.
useOldDefaults = false;
// Restore file mock to a fresh-profile result before enabling.
fileMock.query_exists = () => false;
wins = [w,w2];
run('enable()');
assert.equal(run('instance.appearance'), 'manila');
assert.equal(run('instance.buttonWidth'),120);
assert.equal(run('instance.iconSize'),13);
assert.equal(run('instance.folderDynamic'),true);
assert.equal(run('instance.groupAlignment'),'left');
for (const style of ['classic','raised','floating','minimal','manila']) {
    let starts = [];
    for (const alignment of ['left','center','right']) {
        run(`instance.appearance="${style}";instance.groupAlignment="${alignment}";instance.contentAlignment="right"`);
        timer();
        starts.push(run(style === 'manila' ? 'instance.items[0].x' : 'instance.bar.x'));
        assert.equal(run('instance.items[0].x_align'),2);
        assert.equal(run('instance.items.length'),2);
        if (style === 'manila') assert.equal(run('instance.items[1].x-instance.items[0].x'),120);
    }
    assert(starts[0]<starts[1] && starts[1]<starts[2]);
    assert(Math.abs(starts[0]+starts[2]-2*starts[1])<=1);
    wins=[w]; timer();
    assert(run(style === 'manila' ? 'instance.items[0].x' : 'instance.bar.x')>starts[2]);
    wins=[w,w2]; timer();
}
// Exercise crowded rows at both scales; offsets must remain nonnegative.
for (const scale of [1,2]) {
    context.global.ui_scale=scale;
    wins=Array.from({length:100},(_,i)=>({...w,get_stable_sequence:()=>i+100}));
    for (const style of ['classic','raised','floating','minimal','manila']) {
        run(`instance.appearance="${style}";instance.groupAlignment="right";instance.geometry=""`);
        timer();
        assert.equal(run('instance.items.length'),100);
        if (style==='manila') {
            assert(run('instance.items[0].x>=0 && instance.items[99].x+instance.items[99].width<=1280'));
        } else {
            assert(run('instance.bar.x>=0 && instance.bar.x+instance.bar.width<=1280'));
        }
    }
}
context.global.ui_scale=1;
assert.equal(run('groupOffset(100,120,"right")'),0);
assert.equal(run('groupOffset(100,100,"center")'),0);
assert.equal(run('groupOffset(100,21,"center")'),39);
run('disable()');
console.log('PASS: new defaults, all five group alignments, independent content alignment, resizing and capacity (mocked)');
// Exact previous checksum: preserve old values, refresh default metadata, add one setting.
const prev = JSON.parse(JSON.stringify(schema));
for (const [k,v] of Object.entries(prev)) if ('default' in v) v.value = v.default;
for (const [k,v] of Object.entries(oldDefaults)) prev[k].default = prev[k].value = v;
delete prev['group-alignment']; prev.__md5__ = '3879f55c6bbd600be45b0b820d6ad750';
context.prev = prev;
assert(run('migrateVisibility(prev,migrationSchema)'));
for (const [k,v] of Object.entries(oldDefaults)) { assert.equal(prev[k].value,v); assert.equal(prev[k].default,schema[k].default); }
assert.equal(prev['group-alignment'].value,'left');
assert.equal(run('migrateVisibility(prev,migrationSchema)'),false);
console.log('PASS: v0.2.4 migration preserves values and refreshes factory metadata (mocked)');
