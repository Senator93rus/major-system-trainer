(function(){
const __mods = {};
const __cache = {};
__mods["csv"] = function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseCsv = parseCsv;
const obsidian_1 = require("obsidian");
function parseCsvLine(line, lineNo, delimiter = ",") {
    const out = [];
    let value = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (quoted && line[i + 1] === '"') { value += '"'; i++; }
            else quoted = !quoted;
        }
        else if (ch === delimiter && !quoted) { out.push(value.trim()); value = ""; }
        else value += ch;
    }
    if (quoted) throw new Error(`Строка ${lineNo}: незакрытая кавычка.`);
    out.push(value.trim());
    return out;
}
function detectDelimiter(line) {
    const candidates = [",", ";", "|"];
    return candidates.sort((a, b) => line.split(b).length - line.split(a).length)[0];
}
async function parseCsv(app, content, imagesFolder) {
    const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length < 2) throw new Error("CSV пуст или содержит только заголовок.");
    const delimiter = detectDelimiter(lines[0]);
    const headers = parseCsvLine(lines[0], 1, delimiter).map(h => h.trim().toLocaleLowerCase().replace(/^\s*\|\s*|\s*\|\s*$/g, ""));
    const aliases = {
        number: ["число", "number", "номер"],
        letters: ["согласные", "letters", "consonants"],
        image_word: ["образ", "image_word", "word"],
        image_filename: ["имя файла", "image_filename", "image_file", "filename"]
    };
    const indexes = {};
    for (const [field, names] of Object.entries(aliases)) indexes[field] = headers.findIndex(h => names.includes(h));
    for (const field of ["number", "letters", "image_word"]) {
        if (indexes[field] < 0) throw new Error(`В CSV отсутствует обязательная колонка «${field === "number" ? "Число" : field === "letters" ? "Согласные" : "Образ"}».`);
    }
    const entries = [];
    const warnings = [];
    const seen = new Set();
    for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i], i + 1, delimiter);
        if (cols.length < headers.length) { warnings.push(`Строка ${i + 1}: недостаточно колонок, пропущена.`); continue; }
        const number = cols[indexes.number] ?? "";
        const letters = cols[indexes.letters] ?? "";
        const image_word = cols[indexes.image_word] ?? "";
        let filename = indexes.image_filename >= 0 ? (cols[indexes.image_filename] ?? "") : "";
        if (!number || !image_word || !letters) { warnings.push(`Строка ${i + 1}: Число, Согласные и Образ обязательны, строка пропущена.`); continue; }
        if (seen.has(number)) { warnings.push(`Строка ${i + 1}: повтор номера ${number} внутри CSV, оставлена первая запись.`); continue; }
        seen.add(number);
        let image_path;
        if (!filename && imagesFolder) {
            for (const ext of ["png", "jpg", "jpeg", "webp"]) {
                const candidate = (0, obsidian_1.normalizePath)(`${imagesFolder}/${number}.${ext}`);
                if (app.vault.getAbstractFileByPath(candidate) instanceof obsidian_1.TFile) { filename = `${number}.${ext}`; break; }
            }
        }
        if (filename) {
            const safeName = filename.replace(/\\/g, "/").split("/").pop() ?? filename;
            const path = (0, obsidian_1.normalizePath)(`${imagesFolder}/${safeName}`);
            const file = app.vault.getAbstractFileByPath(path);
            if (file instanceof obsidian_1.TFile) image_path = file.path;
            else warnings.push(`Строка ${i + 1}: изображение «${safeName}» не найдено в ${imagesFolder}. Запись импортирована без изображения.`);
        }
        entries.push({ number, image_word, letters, ...(image_path ? { image_path } : {}) });
    }
    return { entries, warnings };
}

};
__mods["settings"] = function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MajorSystemSettingTab = exports.DEFAULT_SETTINGS = void 0;
const obsidian_1 = require("obsidian");
exports.DEFAULT_SETTINGS = {
    imagesFolder: "",
    displayMode: "text",
    orderMode: "sequential",
    autoplay: false,
    autoplaySeconds: 3,
    caseSensitive: false,
    padNumbers: false
};
class ImageFolderPickerModal extends obsidian_1.Modal {
    constructor(app, onChoose) {
        super(app);
        this.onChoose = onChoose;
    }
    onOpen() {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.createEl("h2", { text: "Выбрать папку изображений" });
        contentEl.createEl("p", { text: "Выбери папку внутри текущего хранилища Obsidian.", cls: "mst-muted" });
        const search = contentEl.createEl("input", { type: "search", placeholder: "Поиск папки…", cls: "mst-folder-picker-search" });
        const list = contentEl.createDiv({ cls: "mst-folder-picker-list" });
        const folders = this.app.vault.getAllLoadedFiles().filter(file => file instanceof obsidian_1.TFolder && file.path.length > 0).sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
        const render = () => {
            list.empty();
            const query = search.value.trim().toLowerCase();
            const filtered = folders.filter(folder => !query || folder.path.toLowerCase().includes(query));
            if (!filtered.length) list.createEl("p", { text: "Папки не найдены.", cls: "mst-muted" });
            filtered.forEach(folder => {
                const row = list.createEl("button", { cls: "mst-folder-picker-item" });
                row.createEl("span", { text: folder.path || "Корень хранилища" });
                row.createEl("span", { text: "Выбрать", cls: "mst-folder-picker-action" });
                row.addEventListener("click", async () => {
                    await this.onChoose(folder.path);
                    this.close();
                });
            });
        };
        search.addEventListener("input", render);
        render();
    }
    onClose() { this.contentEl.empty(); }
}
class MajorSystemSettingTab extends obsidian_1.PluginSettingTab {
    constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
    }
    display() {
        const { containerEl } = this;
        containerEl.empty();
        containerEl.createEl("h2", { text: "Major System Trainer" });
        new obsidian_1.Setting(containerEl)
            .setName("Папка изображений")
            .setDesc("Папка внутри хранилища. Для обычных карточек файлы можно называть по числу (00.png и т. д.). В режиме «Запоминание по картинкам» все изображения из папки показываются по имени в естественном порядке.")
            .addText(t => t.setPlaceholder("MajorSystem/Images")
            .setValue(this.plugin.settings.imagesFolder)
            .onChange(async (value) => {
            this.plugin.settings.imagesFolder = value.trim().replace(/^\/+|\/+$/g, "");
            await this.plugin.saveSettings();
        }))
            .addButton(button => button.setButtonText("Выбрать папку").setCta().onClick(() => {
            new ImageFolderPickerModal(this.app, async (folderPath) => {
                this.plugin.settings.imagesFolder = folderPath;
                await this.plugin.saveSettings();
                this.display();
            }).open();
        }));
        new obsidian_1.Setting(containerEl)
            .setName("Режим обучения по умолчанию")
            .addDropdown(d => d.addOption("text", "Текстовый")
            .addOption("cards", "Карточки")
            .setValue(this.plugin.settings.displayMode)
            .onChange(async (value) => {
            this.plugin.settings.displayMode = value;
            await this.plugin.saveSettings();
        }));
        new obsidian_1.Setting(containerEl)
            .setName("Порядок карточек")
            .addDropdown(d => d.addOption("sequential", "Последовательный")
            .addOption("random", "Случайный")
            .setValue(this.plugin.settings.orderMode)
            .onChange(async (value) => {
            this.plugin.settings.orderMode = value;
            await this.plugin.saveSettings();
        }));
        new obsidian_1.Setting(containerEl)
            .setName("Автоматическая прокрутка")
            .setDesc("В режиме обучения автоматически переходить к следующей записи.")
            .addToggle(t => t.setValue(this.plugin.settings.autoplay)
            .onChange(async (value) => {
            this.plugin.settings.autoplay = value;
            await this.plugin.saveSettings();
        }));
        new obsidian_1.Setting(containerEl)
            .setName("Задержка автопрокрутки (секунды)")
            .addSlider(s => s.setLimits(1, 30, 1)
            .setValue(this.plugin.settings.autoplaySeconds)
            .setDynamicTooltip()
            .onChange(async (value) => {
            this.plugin.settings.autoplaySeconds = value;
            await this.plugin.saveSettings();
        }));
        new obsidian_1.Setting(containerEl)
            .setName("Учитывать регистр в ответах")
            .addToggle(t => t.setValue(this.plugin.settings.caseSensitive)
            .onChange(async (value) => {
            this.plugin.settings.caseSensitive = value;
            await this.plugin.saveSettings();
        }));
        new obsidian_1.Setting(containerEl)
            .setName("Дополнять однозначные номера нулём")
            .setDesc("Например, сравнивать «7» и «07» как одинаковые номера.")
            .addToggle(t => t.setValue(this.plugin.settings.padNumbers)
            .onChange(async (value) => {
            this.plugin.settings.padNumbers = value;
            await this.plugin.saveSettings();
        }));
    }
}
exports.MajorSystemSettingTab = MajorSystemSettingTab;

};
__mods["trainer"] = function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DashboardView = void 0;
const obsidian_1 = require("obsidian");
const main_1 = require("./main");
const csv_1 = require("./csv");
function shuffle(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}
function normalizeAnswer(value, caseSensitive) {
    const trimmed = value.trim().replace(/\s+/g, " ");
    return caseSensitive ? trimmed : trimmed.toLocaleLowerCase();
}
function makeButton(parent, label, action, cls = "") {
    const button = parent.createEl("button", { text: label, cls });
    button.addEventListener("click", action);
    return button;
}
function getAverageAnswerSeconds(history) {
    let answerSeconds = 0;
    let answerCount = 0;
    for (const record of history) {
        const count = Math.max(0, Number(record.total) || 0);
        if (!count) continue;
        let seconds = Number(record.answerTimeTotalSeconds);
        if (!Number.isFinite(seconds)) {
            const perAnswer = Number(record.averageAnswerSeconds);
            seconds = Number.isFinite(perAnswer)
                ? perAnswer * count
                : Math.max(0, Number(record.durationSeconds) || 0);
        }
        answerSeconds += Math.max(0, seconds);
        answerCount += count;
    }
    return answerCount ? answerSeconds / answerCount : null;
}
class DashboardView extends obsidian_1.ItemView {
    constructor(leaf, plugin) {
        super(leaf);
        this.page = "Главная";
        this.plugin = plugin;
    }
    getViewType() { return main_1.VIEW_TYPE_MST; }
    getDisplayText() { return "Major System Trainer"; }
    getIcon() { return "brain-circuit"; }
    async onOpen() { this.render(); }
    async onClose() { this.contentEl.empty(); }
    async openPluginSettings() {
        const setting = this.app.setting;
        if (!setting || typeof setting.open !== "function" || typeof setting.openTabById !== "function") {
            new obsidian_1.Notice("Не удалось открыть настройки Obsidian. Откройте настройки вручную через меню приложения.");
            return;
        }
        try {
            await setting.open();
            setting.openTabById(this.plugin.manifest.id);
        }
        catch (error) {
            console.error("Major System Trainer: failed to open plugin settings", error);
            new obsidian_1.Notice("Не удалось открыть настройки плагина. Откройте их через раздел «Сторонние плагины».");
        }
    }
    async changeDisplayMode(mode) {
        const previous = this.plugin.settings.displayMode;
        this.plugin.settings.displayMode = mode;
        try {
            await this.plugin.saveSettings();
            this.render();
        }
        catch (error) {
            this.plugin.settings.displayMode = previous;
            console.error("Major System Trainer: failed to save display mode", error);
            new obsidian_1.Notice("Не удалось сохранить режим карточек. Проверьте хранилище Obsidian.");
        }
    }
    render() {
        const root = this.contentEl;
        root.empty();
        root.addClass("mst-app");
        const shell = root.createDiv({ cls: "mst-shell" });
        const side = shell.createDiv({ cls: "mst-sidebar" });
        const brand = side.createDiv({ cls: "mst-brand" });
        brand.createDiv({ cls: "mst-brand-mark", text: "M" });
        const brandText = brand.createDiv();
        brandText.createEl("strong", { text: "MAJOR SYSTEM" });
        brandText.createEl("small", { text: "TRAINER" });
        const nav = side.createDiv({ cls: "mst-nav" });
        const pages = [{ name: "Главная", icon: "⌂" }, { name: "Обучение", icon: "▣" }, { name: "Проверка", icon: "✓" }, { name: "Мои образы", icon: "▤" }, { name: "Статистика", icon: "▥" }];
        for (const p of pages) {
            const b = nav.createEl("button", { cls: `mst-nav-item ${this.page === p.name ? "is-active" : ""}` });
            b.createSpan({ text: p.icon, cls: "mst-nav-icon" });
            b.createSpan({ text: p.name });
            b.addEventListener("click", () => { this.page = p.name; this.render(); });
        }
        side.createDiv({ cls: "mst-sidebar-spacer" });
        const settings = side.createEl("button", { cls: "mst-nav-item" });
        settings.createSpan({ text: "⚙", cls: "mst-nav-icon" });
        settings.createSpan({ text: "Настройки" });
        settings.addEventListener("click", () => this.openPluginSettings());
        const main = shell.createDiv({ cls: "mst-content" });
        const top = main.createDiv({ cls: "mst-topbar" });
        top.createDiv({ text: this.page, cls: "mst-page-kicker" });
        top.createDiv({ text: "Тренажёр системы образов", cls: "mst-muted" });
        const body = main.createDiv({ cls: "mst-page" });
        if (this.page === "Главная")
            this.renderHome(body);
        else if (this.page === "Обучение")
            this.renderLearning(body);
        else if (this.page === "Проверка")
            this.renderQuiz(body);
        else if (this.page === "Мои образы")
            this.renderEntries(body);
        else
            this.renderStats(body);
    }
    card(parent, title, desc, action, icon) { const c = parent.createDiv({ cls: "mst-action-card" }); c.createDiv({ text: icon, cls: "mst-action-icon" }); c.createEl("h3", { text: title }); c.createEl("p", { text: desc }); c.createEl("button", { text: "Открыть →" }).addEventListener("click", action); }
    renderHome(el) {
        const hero = el.createDiv({ cls: "mst-hero" });
        hero.createDiv({ text: "MAJOR SYSTEM TRAINER", cls: "mst-eyebrow" });
        hero.createEl("h1", { text: "Запоминай числа.\nСоздавай образы." });
        hero.createEl("p", { text: "Тренируй ассоциации, проверяй себя и отслеживай прогресс." });
        const stats = el.createDiv({ cls: "mst-stat-grid" });
        const hist = this.plugin.trainingHistory;
        const qTotal = hist.reduce((sum,h) => sum + (h.total || 0), 0);
        const cTotal = hist.reduce((sum,h) => sum + (h.correct || 0), 0);
        const averageAnswer = getAverageAnswerSeconds(hist);
        [[String(this.plugin.entries.length), "Образов в базе"], [qTotal ? `${Math.round(cTotal/qTotal*100)}%` : "—", "Точность ответов"], [String(hist.length), "Тренировок"], [averageAnswer != null ? `${averageAnswer.toFixed(2)} сек.` : "—", "Среднее время ответа"]].forEach(([v, l]) => { const c = stats.createDiv({ cls: "mst-stat-card" }); c.createDiv({ text: v, cls: "mst-stat-value" }); c.createDiv({ text: l, cls: "mst-stat-label" }); });
        el.createEl("h2", { text: "Быстрый старт", cls: "mst-section-title" });
        const grid = el.createDiv({ cls: "mst-action-grid" });
        this.card(grid, "Обучение", "Повторение образов по карточкам", () => { this.page = "Обучение"; this.render(); }, "▣");
        this.card(grid, "Проверка", "Проверь, насколько хорошо запомнил образы", () => { this.page = "Проверка"; this.render(); }, "✓");
        this.card(grid, "Мои образы", "Управление личной базой образов", () => { this.page = "Мои образы"; this.render(); }, "▤");
    }
    renderLearning(el) {
        el.createEl("h1", { text: "Обучение" });
        el.createEl("p", { text: "Выбери способ повторения образов и внешний вид карточек.", cls: "mst-muted" });
        const modePanel = el.createDiv({ cls: "mst-learning-mode-panel" });
        modePanel.createEl("h3", { text: "Вид карточек" });
        const selector = modePanel.createDiv({ cls: "mst-mode-selector" });
        const textMode = makeButton(selector, "Текстовые карточки", () => this.changeDisplayMode("text"), `mst-mode-option ${this.plugin.settings.displayMode === "text" ? "is-active" : ""}`);
        textMode.setAttr("aria-pressed", String(this.plugin.settings.displayMode === "text"));
        const visualMode = makeButton(selector, "Визуальные карточки", () => this.changeDisplayMode("cards"), `mst-mode-option ${this.plugin.settings.displayMode === "cards" ? "is-active" : ""}`);
        visualMode.setAttr("aria-pressed", String(this.plugin.settings.displayMode === "cards"));
        modePanel.createEl("p", { text: this.plugin.settings.displayMode === "cards" ? "На карточке будет показываться изображение, число и образ. Для изображений у записей должен быть указан путь или файлы должны называться по номеру (например, 07.png)." : "На карточке будут показываться число, образ, согласные и доступное изображение.", cls: "mst-muted" });
        const grid = el.createDiv({ cls: "mst-action-grid" });
        this.card(grid, "Повторение базы", "Повторяй записи из своей базы в выбранном выше формате карточек", () => new LearnModal(this.app, this.plugin).open(), "▣");
        this.card(grid, "Запоминание по картинкам", "Показывай изображения из выбранной папки по одному, без текста поверх", () => new FolderImageModal(this.app, this.plugin).open(), "▧");
        const note = el.createDiv({ cls: "mst-panel mst-learning-folder-note" });
        note.createEl("p", { text: `В базе ${this.plugin.entries.length} записей. Папка изображений: ${this.plugin.settings.imagesFolder || "не указана"}.`, cls: "mst-muted" });
        makeButton(note, "Настроить папку изображений", () => this.openPluginSettings());
    }
    renderQuiz(el) { el.createEl("h1", { text: "Проверка знаний" }); el.createEl("p", { text: "Выбери направление проверки и проверь, насколько быстро вспоминаются образы.", cls: "mst-muted" }); const panel = el.createDiv({ cls: "mst-panel mst-launch-panel" }); panel.createDiv({ text: "✓", cls: "mst-launch-icon" }); panel.createEl("h2", { text: "Готов проверить себя?" }); panel.createEl("p", { text: "Вопросы будут перемешаны. В конце увидишь количество ошибок и среднее время ответа." }); makeButton(panel, "Настроить проверку", () => new QuizSetupModal(this.app, this.plugin).open(), "mod-cta"); }
    renderEntries(el) { el.createEl("h1", { text: "Мои образы" }); const bar = el.createDiv({ cls: "mst-toolbar" }); const search = bar.createEl("input", { attr: { type: "search", placeholder: "Поиск по числу или образу…" } }); makeButton(bar, "＋ Добавить", () => new EntryModal(this.app, this.plugin).open(), "mod-cta"); makeButton(bar, "Импорт CSV", () => new ImportModal(this.app, this.plugin).open()); makeButton(bar, "Экспорт CSV", async () => { const csvCell = value => `"${String(value ?? "").replace(/"/g, '""')}"`; const rows = [["Число", "Согласные", "Образ"], ...this.plugin.entries.map(e => [e.number, e.letters, e.image_word])]; const csv = rows.map(row => row.map(csvCell).join(",")).join("\r\n"); let path = "MajorSystem-export.csv", n = 1; while (this.app.vault.getAbstractFileByPath(path)) path = `MajorSystem-export-${n++}.csv`; await this.app.vault.create(path, csv); new obsidian_1.Notice(`CSV экспортирован: ${path}`); }); const table = el.createDiv({ cls: "mst-table-wrap" }); const draw = () => { table.empty(); const t = table.createEl("table", { cls: "mst-table" }); const head = t.createEl("thead").createEl("tr"); ["Число", "Согласные", "Образ", "Действия"].forEach(x => head.createEl("th", { text: x })); const body = t.createEl("tbody"); const q = search.value.toLocaleLowerCase(); for (const e of this.plugin.entries.filter(x => `${x.number} ${x.letters} ${x.image_word}`.toLocaleLowerCase().includes(q))) {
        const tr = body.createEl("tr");
        tr.createEl("td", { text: e.number });
        tr.createEl("td", { text: e.letters });
        tr.createEl("td", { text: e.image_word });
        const td = tr.createEl("td");
        makeButton(td, "Изменить", () => new EntryModal(this.app, this.plugin, e).open());
        makeButton(td, "Удалить", async () => { this.plugin.entries = this.plugin.entries.filter(x => x.number !== e.number); await this.plugin.saveEntries(); this.render(); new obsidian_1.Notice("Запись удалена."); });
    } }; search.addEventListener("input", draw); draw(); el.createEl("p", { text: "CSV использует колонки в порядке: Число, Согласные, Образ. Экспорт создаёт CSV-файл в корне хранилища.", cls: "mst-muted" }); }
    renderStats(el) {
        el.createEl("h1", { text: "Статистика" });
        const history = [...this.plugin.trainingHistory].reverse();
        const total = history.length;
        const questions = history.reduce((sum, h) => sum + (Number(h.total) || 0), 0);
        const correct = history.reduce((sum, h) => sum + (Number(h.correct) || 0), 0);
        const accuracy = questions ? Math.round(correct / questions * 100) : 0;
        const averageAnswer = getAverageAnswerSeconds(history);
        const stats = el.createDiv({ cls: "mst-stat-grid" });
        [[String(total), "Тренировок"], [questions ? `${accuracy}%` : "—", "Точность"], [String(questions), "Ответов"], [averageAnswer != null ? `${averageAnswer.toFixed(2)} сек.` : "—", "Среднее время ответа"]].forEach(([v,l]) => { const c=stats.createDiv({cls:"mst-stat-card"}); c.createDiv({text:v,cls:"mst-stat-value"}); c.createDiv({text:l,cls:"mst-stat-label"}); });
        const panel = el.createDiv({ cls: "mst-panel" });
        panel.createEl("h2", { text: "История тренировок" });
        if (!history.length) { panel.createEl("p", { text: "Пока нет завершённых проверок. Результаты будут автоматически сохраняться после каждой проверки.", cls: "mst-muted" }); return; }
        const table = panel.createEl("table", { cls: "mst-table" });
        const head = table.createEl("thead").createEl("tr");
        ["Дата", "Режим", "Результат", "Точность", "Среднее на вопрос"].forEach(x => head.createEl("th", { text:x }));
        const body = table.createEl("tbody");
        for (const h of history.slice(0,100)) {
            const tr = body.createEl("tr");
            const date = new Date(h.date);
            tr.createEl("td", { text: Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("ru-RU") });
            tr.createEl("td", { text: h.mode === "pictures" ? "Картинки" : h.mode === "number" ? "Образ → число" : "Число → образ" });
            tr.createEl("td", { text: h.mode === "pictures" ? `${h.imagesViewed || 0} просмотрено` : `${h.correct}/${h.total}` });
            tr.createEl("td", { text: h.accuracy == null ? "—" : `${h.accuracy}%` });
            let perQuestion = null;
            if (Number(h.total) > 0) {
                if (h.averageAnswerSeconds != null && Number.isFinite(Number(h.averageAnswerSeconds))) perQuestion = Number(h.averageAnswerSeconds);
                else if (Number.isFinite(Number(h.answerTimeTotalSeconds))) perQuestion = Number(h.answerTimeTotalSeconds) / Number(h.total);
                else if (Number(h.durationSeconds) > 0) perQuestion = Number(h.durationSeconds) / Number(h.total);
            }
            tr.createEl("td", { text: perQuestion == null ? "—" : `${perQuestion.toFixed(2)} сек.` });
        }
    }
}
exports.DashboardView = DashboardView;
class EntryModal extends obsidian_1.Modal {
    constructor(app, plugin, entry) { super(app); this.plugin = plugin; this.entry = entry; }
    onOpen() {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.createEl("h2", { text: this.entry ? "Изменить запись" : "Новая запись" });
        let number = this.entry?.number ?? "";
        let word = this.entry?.image_word ?? "";
        let letters = this.entry?.letters ?? "";
        let image = this.entry?.image_path ?? "";
        const field = (name, value, placeholder, setter) => {
            contentEl.createEl("label", { text: name });
            const input = contentEl.createEl("input");
            input.type = "text";
            input.value = value;
            input.placeholder = placeholder;
            input.addClass("mst-answer");
            input.addEventListener("input", () => setter(input.value));
            return input;
        };
        field("Цифра / номер", number, "Например, 00 или 7", v => number = v.trim());
        field("Слово-образ", word, "Например, Сос", v => word = v.trim());
        field("Буквы", letters, "Например, 0 - С,З", v => letters = v.trim());
        field("Путь к изображению (необязательно)", image, "MajorSystem/Images/sos.png", v => image = v.trim());
        makeButton(contentEl, "Сохранить", async () => {
            if (!number || !word || !letters) {
                new obsidian_1.Notice("Заполните номер, слово и буквы.");
                return;
            }
            if (this.plugin.entries.some(e => e.number === number && e.number !== this.entry?.number)) {
                new obsidian_1.Notice("Такая цифра уже есть в базе.");
                return;
            }
            if (image && !(this.plugin.app.vault.getAbstractFileByPath((0, obsidian_1.normalizePath)(image)) instanceof obsidian_1.TFile)) {
                new obsidian_1.Notice("Файл изображения не найден. Проверьте путь внутри хранилища.");
                return;
            }
            if (this.entry && this.entry.number !== number) {
                this.plugin.entries = this.plugin.entries.filter(e => e.number !== this.entry.number);
            }
            const ok = await this.plugin.addEntry({ number, image_word: word, letters, ...(image ? { image_path: image } : {}) }, true);
            if (ok) {
                new obsidian_1.Notice("Запись сохранена.");
                this.close();
            }
        });
    }
    onClose() { this.contentEl.empty(); }
}
class ImportModal extends obsidian_1.Modal {
    constructor(app, plugin) { super(app); this.plugin = plugin; }
    onOpen() {
        const { contentEl } = this;
        contentEl.createEl("h2", { text: "Импорт CSV" });
        contentEl.createEl("p", { text: "Укажите путь к CSV-файлу внутри хранилища. Формат колонок: Число, Согласные, Образ. Поддерживаются CSV с разделителем запятая, точка с запятой или |." });
        const pathInput = contentEl.createEl("input");
        pathInput.type = "text";
        pathInput.placeholder = "MajorSystem/import.csv";
        pathInput.addClass("mst-answer");
        const overwrite = contentEl.createEl("input");
        overwrite.type = "checkbox";
        const label = contentEl.createEl("label", { text: " Перезаписывать существующие записи" });
        label.prepend(overwrite);
        makeButton(contentEl, "Импортировать", async () => {
            const path = (0, obsidian_1.normalizePath)(pathInput.value.trim());
            const file = this.plugin.app.vault.getAbstractFileByPath(path);
            if (!(file instanceof obsidian_1.TFile)) {
                new obsidian_1.Notice("CSV-файл не найден в хранилище.");
                return;
            }
            try {
                const parsed = await (0, csv_1.parseCsv)(this.plugin.app, await this.plugin.app.vault.read(file), this.plugin.settings.imagesFolder);
                const result = await this.plugin.importEntries(parsed.entries, overwrite.checked);
                new obsidian_1.Notice(`Импорт завершён: добавлено ${result.added}, заменено ${result.replaced}, пропущено ${result.skipped}.`);
                if (parsed.warnings.length)
                    new obsidian_1.Notice(parsed.warnings.slice(0, 3).join(" "), 8000);
                this.close();
            }
            catch (error) {
                new obsidian_1.Notice(`Ошибка CSV: ${error instanceof Error ? error.message : String(error)}`, 8000);
            }
        });
    }
    onClose() { this.contentEl.empty(); }
}
class LearnModal extends obsidian_1.Modal {
    constructor(app, plugin) {
        super(app);
        this.items = [];
        this.index = 0;
        this.plugin = plugin;
    }
    onOpen() {
        this.items = [...this.plugin.entries].sort((a, b) => Number(a.number) - Number(b.number));
        if (this.plugin.settings.orderMode === "random")
            this.items = shuffle(this.items);
        this.render();
    }
    render() {
        const { contentEl } = this;
        if (this.timer !== undefined)
            window.clearTimeout(this.timer);
        this.timer = undefined;
        contentEl.empty();
        contentEl.addClass("mst-main");
        contentEl.createEl("h2", { text: "Повторить (выучить)" });
        if (!this.items.length) {
            contentEl.createEl("p", { text: "Сначала добавьте записи в базу." });
            return;
        }
        const entry = this.items[this.index];
        contentEl.createEl("p", { text: `${this.index + 1} / ${this.items.length}`, cls: "mst-muted" });
        const center = contentEl.createDiv({ cls: "mst-center" });
        if (this.plugin.settings.displayMode === "cards") {
            const url = this.plugin.imageUrl(entry.image_path, entry.number);
            if (url)
                center.createEl("img", { attr: { src: url, alt: entry.image_word }, cls: "mst-image" });
            else
                center.createEl("p", { text: "Для этой записи изображение не задано.", cls: "mst-muted" });
            center.createEl("div", { text: `${entry.number} — ${entry.image_word}`, cls: "mst-word" });
        }
        else {
            center.createEl("div", { text: entry.number, cls: "mst-number" });
            center.createEl("div", { text: entry.image_word, cls: "mst-word" });
            center.createEl("div", { text: entry.letters, cls: "mst-letters" });
            const url = this.plugin.imageUrl(entry.image_path, entry.number);
            if (url)
                center.createEl("img", { attr: { src: url, alt: entry.image_word }, cls: "mst-image" });
        }
        const actions = contentEl.createDiv({ cls: "mst-actions" });
        makeButton(actions, "Назад", () => { this.index = (this.index - 1 + this.items.length) % this.items.length; this.render(); });
        makeButton(actions, "Вперёд", () => this.next());
        makeButton(actions, "Закрыть", () => this.close());
        if (this.plugin.settings.autoplay && this.items.length > 1) {
            this.timer = window.setTimeout(() => this.next(), this.plugin.settings.autoplaySeconds * 1000);
        }
    }
    next() { this.index = (this.index + 1) % this.items.length; this.render(); }
    onClose() { if (this.timer !== undefined)
        window.clearTimeout(this.timer); this.contentEl.empty(); }
}
class FolderImageModal extends obsidian_1.Modal {
    constructor(app, plugin) { super(app); this.plugin = plugin; this.index = 0; this.files = []; this.viewed = new Set(); this.startedAt = Date.now(); this.savedSession = false; }
    onOpen() {
        this.modalEl.addClass("mst-image-only-modal-shell");
        const folderPath = (this.plugin.settings.imagesFolder || "").replace(/^\/+|\/+$/g, "");
        if (!folderPath) { new obsidian_1.Notice("Сначала укажи папку изображений в настройках плагина."); this.close(); return; }
        const folder = this.app.vault.getAbstractFileByPath((0, obsidian_1.normalizePath)(folderPath));
        if (!(folder instanceof obsidian_1.TFolder)) { new obsidian_1.Notice(`Папка не найдена: ${folderPath}`); this.close(); return; }
        this.files = this.app.vault.getFiles().filter(f => f.path.startsWith(folder.path + "/") && /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)).sort((a,b) => a.path.localeCompare(b.path, "ru", { numeric:true, sensitivity:"base" }));
        if (!this.files.length) { new obsidian_1.Notice("В выбранной папке не найдено изображений."); this.close(); return; }
        this.renderImage();
    }
    renderImage() {
        const { contentEl } = this; contentEl.empty(); contentEl.addClass("mst-image-only-modal");
        const stage = contentEl.createDiv({ cls:"mst-image-only-stage" });
        const file = this.files[this.index];
        this.viewed.add(file.path);
        stage.createEl("img", { cls:"mst-image-only", attr:{ src:this.app.vault.getResourcePath(file), alt:"Карточка для запоминания" } });
        const controls = contentEl.createDiv({ cls:"mst-image-only-controls" });
        const back = controls.createEl("button", { text:"← Назад" });
        back.addEventListener("click", () => { this.index = (this.index - 1 + this.files.length) % this.files.length; this.renderImage(); });
        const next = controls.createEl("button", { text:"Вперёд →", cls:"mod-cta" });
        next.addEventListener("click", () => { this.index = (this.index + 1) % this.files.length; this.renderImage(); });
    }
    onClose() {
        this.contentEl.empty();
        if (!this.savedSession && this.viewed.size) {
            this.savedSession = true;
            void this.plugin.addTrainingRecord({ date:new Date().toISOString(), mode:"pictures", total:0, correct:0, errors:0, accuracy:null, durationSeconds:Math.max(0,(Date.now()-this.startedAt)/1000), imagesViewed:this.viewed.size }).catch(error => {
                console.error("Major System Trainer: failed to save picture session", error);
                new obsidian_1.Notice("Не удалось сохранить просмотр изображений в статистику.");
            });
        }
    }
}
class QuizSetupModal extends obsidian_1.Modal {
    constructor(app, plugin) { super(app); this.plugin = plugin; }
    onOpen() {
        const { contentEl } = this;
        contentEl.createEl("h2", { text: "Настройка проверки" });
        const numbers = this.plugin.entries.map(e => Number(e.number)).filter(n => Number.isFinite(n));
        const minDefault = numbers.length ? Math.min(...numbers) : 0;
        const maxDefault = numbers.length ? Math.max(...numbers) : 99;
        contentEl.createEl("label", { text: "От" });
        const from = contentEl.createEl("input");
        from.type = "number";
        from.value = String(minDefault);
        contentEl.createEl("label", { text: "До" });
        const to = contentEl.createEl("input");
        to.type = "number";
        to.value = String(maxDefault);
        const type = contentEl.createEl("select");
        type.createEl("option", { text: "Спрашивать цифры", attr: { value: "number" } });
        type.createEl("option", { text: "Спрашивать образы", attr: { value: "image" } });
        makeButton(contentEl, "Начать", () => {
            const low = Number(from.value), high = Number(to.value);
            if (!Number.isInteger(low) || !Number.isInteger(high) || low > high) {
                new obsidian_1.Notice("Проверьте диапазон.");
                return;
            }
            const selected = this.plugin.entries.filter(e => Number(e.number) >= low && Number(e.number) <= high);
            if (!selected.length) {
                new obsidian_1.Notice("В выбранном диапазоне нет записей.");
                return;
            }
            this.close();
            new QuizModal(this.app, this.plugin, selected, type.value).open();
        });
    }
    onClose() { this.contentEl.empty(); }
}
class QuizModal extends obsidian_1.Modal {
    constructor(app, plugin, entries, mode) {
        super(app);
        this.index = 0;
        this.startedAt = 0;
        this.results = [];
        this.plugin = plugin;
        this.questions = shuffle(entries);
        this.mode = mode;
        this.trainingStartedAt = Date.now();
        this.historySaved = false;
    }
    onOpen() { this.renderQuestion(); }
    renderQuestion() {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass("mst-main");
        contentEl.createEl("h2", { text: "Проверка" });
        if (this.index >= this.questions.length) {
            void this.renderResults();
            return;
        }
        const entry = this.questions[this.index];
        contentEl.createEl("p", { text: `Вопрос ${this.index + 1} из ${this.questions.length}`, cls: "mst-muted" });
        const center = contentEl.createDiv({ cls: "mst-center" });
        if (this.mode === "number") {
            center.createEl("div", { text: entry.image_word, cls: "mst-word" });
            center.createEl("div", { text: entry.letters, cls: "mst-letters" });
            const url = this.plugin.imageUrl(entry.image_path, entry.number);
            if (url)
                center.createEl("img", { attr: { src: url, alt: entry.image_word }, cls: "mst-image" });
        }
        else {
            center.createEl("div", { text: entry.number, cls: "mst-number" });
        }
        contentEl.createEl("label", { text: this.mode === "number" ? "Введите цифру:" : "Введите слово-образ:" });
        this.input = contentEl.createEl("input");
        this.input.type = "text";
        this.input.placeholder = "Ваш ответ…";
        this.input.addClass("mst-answer");
        this.input.addEventListener("keydown", event => { if (event.key === "Enter")
            this.submitAnswer(); });
        makeButton(contentEl, "Ответить", () => this.submitAnswer());
        this.startedAt = performance.now();
        window.setTimeout(() => this.input?.focus(), 0);
    }
    submitAnswer() {
        if (!this.input || !this.input.value.trim()) {
            new obsidian_1.Notice("Введите ответ.");
            return;
        }
        const entry = this.questions[this.index];
        const raw = this.input.value.trim();
        const expected = this.mode === "number" ? entry.number : entry.image_word;
        let correct;
        if (this.mode === "number") {
            const normalizeNumber = (v) => this.plugin.settings.padNumbers ? String(Number(v)) : v.trim();
            correct = normalizeNumber(raw) === normalizeNumber(expected);
        }
        else {
            correct = normalizeAnswer(raw, this.plugin.settings.caseSensitive) === normalizeAnswer(expected, this.plugin.settings.caseSensitive);
        }
        this.results.push({ entry, answer: raw, correct, elapsed: (performance.now() - this.startedAt) / 1000, expected });
        this.index++;
        this.renderQuestion();
    }
    async renderResults() {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.createEl("h2", { text: "Результаты проверки" });
        const errors = this.results.filter(r => !r.correct);
        const answerTimeTotalSeconds = this.results.reduce((sum, r) => sum + (Number(r.elapsed) || 0), 0);
        const average = this.results.length ? answerTimeTotalSeconds / this.results.length : 0;
        const correctCount = this.results.filter(r => r.correct).length;
        const durationSeconds = Math.max(0, (Date.now() - this.trainingStartedAt) / 1000);
        const record = {
            id: `quiz-${this.trainingStartedAt}`,
            date: new Date().toISOString(),
            mode: this.mode,
            total: this.results.length,
            correct: correctCount,
            errors: errors.length,
            accuracy: this.results.length ? Math.round(correctCount / this.results.length * 100) : 0,
            durationSeconds,
            answerTimeTotalSeconds,
            averageAnswerSeconds: average
        };
        let saveError = null;
        if (!this.historySaved && this.results.length) {
            try {
                await this.plugin.addTrainingRecord(record);
                this.historySaved = true;
            }
            catch (error) {
                saveError = error;
                console.error("Major System Trainer: failed to save quiz result", error);
            }
        }
        const stats = contentEl.createDiv({ cls: "mst-stats" });
        stats.createEl("p", { text: `Вопросов: ${this.results.length}` });
        stats.createEl("p", { text: `Ошибок: ${errors.length}` });
        stats.createEl("p", { text: `Среднее время ответа на один вопрос: ${average.toFixed(2)} сек.` });
        const saveStatus = contentEl.createEl("p", { cls: this.historySaved ? "mst-save-success" : "mst-save-warning" });
        saveStatus.setText(this.historySaved ? "Результат сохранён в статистику." : "Не удалось сохранить результат в статистику. Проверьте доступ к хранилищу и повторите сохранение.");
        if (!this.historySaved) {
            const retry = makeButton(contentEl, "Повторить сохранение", async () => {
                retry.disabled = true;
                try {
                    await this.plugin.addTrainingRecord(record);
                    this.historySaved = true;
                    saveStatus.setText("Результат сохранён в статистику.");
                    saveStatus.removeClass("mst-save-warning");
                    saveStatus.addClass("mst-save-success");
                    retry.remove();
                }
                catch (error) {
                    console.error("Major System Trainer: retry to save quiz result failed", error);
                    retry.disabled = false;
                    new obsidian_1.Notice("Не удалось сохранить результат. Проверьте хранилище Obsidian и попробуйте ещё раз.");
                }
            });
        }
        if (errors.length) {
            contentEl.createEl("h3", { text: "Вопросы с ошибками" });
            for (const result of errors) {
                contentEl.createEl("p", { text: `${result.entry.number} — ${result.entry.image_word}: ваш ответ «${result.answer}», правильно «${result.expected}».` });
            }
        }
        else
            contentEl.createEl("p", { text: "Отлично! Ошибок нет." });
        makeButton(contentEl, "Закрыть", () => this.close());
        makeButton(contentEl, "Повторить проверку", () => {
            const entries = [...this.questions];
            this.close();
            new QuizModal(this.app, this.plugin, entries, this.mode).open();
        });
    }
    onClose() { this.contentEl.empty(); }
}

};
__mods["main"] = function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VIEW_TYPE_MST = void 0;
const obsidian_1 = require("obsidian");
const settings_1 = require("./settings");
const trainer_1 = require("./trainer");
exports.VIEW_TYPE_MST = "major-system-trainer-view";
class MajorSystemTrainerPlugin extends obsidian_1.Plugin {
    constructor() {
        super(...arguments);
        this.settings = { ...settings_1.DEFAULT_SETTINGS };
        this.entries = [];
        this.trainingHistory = [];
    }
    async onload() {
        await this.loadDataFromDisk();
        this.registerView(exports.VIEW_TYPE_MST, leaf => new trainer_1.DashboardView(leaf, this));
        this.addSettingTab(new settings_1.MajorSystemSettingTab(this.app, this));
        this.addCommand({
            id: "open-major-system-trainer",
            name: "Открыть Major System Trainer",
            callback: () => this.activateView()
        });
        this.addRibbonIcon("brain-circuit", "Major System Trainer", () => {
            void this.activateView();
        });
        this.addStyles();
    }
    onunload() {
        this.app.workspace.detachLeavesOfType(exports.VIEW_TYPE_MST);
    }
    async activateView() {
        const existing = this.app.workspace.getLeavesOfType(exports.VIEW_TYPE_MST);
        let leaf;
        if (existing.length)
            leaf = existing[0];
        else
            leaf = this.app.workspace.getLeaf("tab");
        await leaf.setViewState({ type: exports.VIEW_TYPE_MST, active: true });
        this.app.workspace.revealLeaf(leaf);
    }
    async loadDataFromDisk() {
        const data = await this.loadData();
        this.settings = { ...settings_1.DEFAULT_SETTINGS, ...(data?.settings ?? {}) };
        this.entries = Array.isArray(data?.entries) ? data.entries : [];
        this.trainingHistory = Array.isArray(data?.trainingHistory) ? data.trainingHistory : [];
    }
    async saveSettings() {
        await this.saveData({ settings: this.settings, entries: this.entries, trainingHistory: this.trainingHistory });
    }
    async addTrainingRecord(record) {
        const previousHistory = this.trainingHistory;
        const nextHistory = [...this.trainingHistory];
        const existingIndex = record.id ? nextHistory.findIndex(item => item.id === record.id) : -1;
        if (existingIndex >= 0) nextHistory[existingIndex] = record;
        else nextHistory.push(record);
        this.trainingHistory = nextHistory.slice(-1000);
        try {
            await this.saveSettings();
        }
        catch (error) {
            this.trainingHistory = previousHistory;
            throw error;
        }
    }
    async saveEntries() {
        await this.saveSettings();
    }
    imageUrl(path, number) {
        const candidates = path ? [path] : number && this.settings.imagesFolder
            ? ["png", "jpg", "jpeg", "webp"].map(ext => `${this.settings.imagesFolder}/${number}.${ext}`)
            : [];
        for (const candidate of candidates) {
            const file = this.app.vault.getAbstractFileByPath((0, obsidian_1.normalizePath)(candidate));
            if (file instanceof obsidian_1.TFile)
                return this.app.vault.getResourcePath(file);
        }
        return undefined;
    }
    async addEntry(entry, overwrite = false) {
        const index = this.entries.findIndex(e => e.number === entry.number);
        if (index >= 0 && !overwrite)
            return false;
        if (index >= 0)
            this.entries[index] = entry;
        else
            this.entries.push(entry);
        this.entries.sort((a, b) => Number(a.number) - Number(b.number) || a.number.localeCompare(b.number));
        await this.saveEntries();
        return true;
    }
    async importEntries(incoming, overwrite) {
        let added = 0, replaced = 0, skipped = 0;
        for (const entry of incoming) {
            const index = this.entries.findIndex(e => e.number === entry.number);
            if (index >= 0) {
                if (overwrite) {
                    this.entries[index] = entry;
                    replaced++;
                }
                else
                    skipped++;
            }
            else {
                this.entries.push(entry);
                added++;
            }
        }
        this.entries.sort((a, b) => Number(a.number) - Number(b.number) || a.number.localeCompare(b.number));
        await this.saveEntries();
        return { added, replaced, skipped };
    }
    addStyles() {
        const style = document.createElement("style");
        style.id = "major-system-trainer-styles";
        style.textContent = `
      .mst-main { padding: 8px 0; }
      .mst-center { text-align:center; padding: 28px 12px; }
      .mst-number { font-size: clamp(3rem, 12vw, 6rem); font-weight:700; line-height:1.1; }
      .mst-word { font-size: clamp(1.8rem, 7vw, 3rem); margin-top:16px; }
      .mst-letters { color:var(--text-muted); font-size:1rem; margin-top:12px; }
      .mst-image { max-width: min(100%, 520px); max-height: 48vh; object-fit:contain; border-radius:10px; }
      .mst-actions { display:flex; gap:8px; justify-content:center; flex-wrap:wrap; margin-top:18px; }
      .mst-answer { width:100%; max-width:420px; }
      .mst-stats { padding:12px; border:1px solid var(--background-modifier-border); border-radius:8px; }
      .mst-entry-list { max-height:240px; overflow:auto; border:1px solid var(--background-modifier-border); border-radius:8px; padding:8px; }
      .mst-entry-row { display:flex; justify-content:space-between; gap:12px; padding:5px 2px; border-bottom:1px solid var(--background-modifier-border); }
      .mst-muted { color:var(--text-muted); }
      .mst-image-only-modal-shell { width:min(94vw, 1200px); }
      .mst-image-only-modal-shell .modal-close-button { display:none; }
      .mst-image-only-modal { width:min(92vw, 1100px); }
      .mst-image-only-stage { width:100%; height:min(72vh, 760px); display:flex; align-items:center; justify-content:center; overflow:hidden; }
      .mst-image-only { display:block; max-width:100%; max-height:100%; width:auto; height:auto; object-fit:contain; border-radius:8px; }
      .mst-image-only-controls { display:flex; justify-content:space-between; gap:12px; margin-top:14px; }
      .mst-image-only-controls button { min-width:120px; }
      .mst-folder-picker-search { width:100%; margin:8px 0 12px; padding:10px; }
      .mst-folder-picker-list { max-height:55vh; overflow-y:auto; display:flex; flex-direction:column; gap:6px; }
      .mst-folder-picker-item { display:flex; justify-content:space-between; gap:12px; width:100%; padding:10px 12px; text-align:left; border:1px solid var(--background-modifier-border); border-radius:8px; background:var(--background-secondary); color:var(--text-normal); cursor:pointer; }
      .mst-folder-picker-action { color:var(--text-accent); }
      .mst-learning-mode-panel { margin:18px 0 22px; padding:16px; border:1px solid var(--background-modifier-border); border-radius:14px; background:var(--background-secondary); }
      .mst-learning-mode-panel h3 { margin:0 0 12px; }
      .mst-mode-selector { display:flex; gap:8px; flex-wrap:wrap; }
      .mst-mode-option { padding:9px 14px; border:1px solid var(--background-modifier-border); border-radius:9px; background:var(--background-primary); color:var(--text-normal); cursor:pointer; }
      .mst-mode-option.is-active { border-color:var(--interactive-accent); background:var(--interactive-accent); color:var(--text-on-accent); }
      .mst-learning-folder-note { margin-top:16px; }
      .mst-save-success { color:var(--text-success); }
      .mst-save-warning { color:var(--text-error); }
    `;
        document.head.appendChild(style);
    }
}
exports.default = MajorSystemTrainerPlugin;

};
function __load(name){ if(name==='obsidian') return require('obsidian'); if(__cache[name]) return __cache[name].exports; const mod={exports:{}}; __cache[name]=mod; const fn=__mods[name]; if(!fn) throw new Error('Module not found: '+name); fn(mod,mod.exports,(id)=>{ if(id==='obsidian') return require('obsidian'); return __load(id.replace(/^\.\//,'')); }); return mod.exports; }
const entry=__load('main'); module.exports=entry.default;
})();
