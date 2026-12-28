"""Small runtime i18n helper for backend-facing user messages."""

from __future__ import annotations

from typing import Any


def _parse_language(language: str | None) -> str:
    raw = (language or "en").strip().lower()
    normalized = raw.replace("_", "-")
    if normalized in {
        "zh-tw",
        "zh-hk",
        "zh-mo",
        "traditional chinese",
        "繁體中文",
        "繁体中文",
    } or normalized.startswith("zh-hant"):
        return "zh-tw"
    if raw.startswith("zh") or raw in {"cn", "chinese"}:
        return "zh"
    if raw.startswith("pt") or raw in {"pt-br", "portuguese", "português"}:
        return "pt"
    if raw.startswith("fr") or raw in {"french", "francais", "français"}:
        return "fr"
    if raw.replace("_", "-").split("-", 1)[0] == "tr" or raw in {"turkish", "türkçe"}:
        return "tr"
    if raw.replace("_", "-").split("-", 1)[0] == "it" or raw in {"italian", "italiano"}:
        return "it"
    if raw.replace("_", "-").split("-", 1)[0] == "hu" or raw in {"hungarian", "magyar"}:
        return "hu"
    if raw.replace("_", "-").split("-", 1)[0] == "vi" or raw in {"vietnamese", "tiếng việt"}:
        return "vi"
    return "en"


_MESSAGES: dict[str, dict[str, str]] = {
    "it": {
        "classroom.edit.save": "Salva",
        "classroom.edit.cancel": "Annulla",
        "classroom.edit.question": "Domanda {number}",
        "classroom.edit.points": "punti: {points}",
        "classroom.edit.correct": "Risposta corretta",
        "classroom.edit.written": "Risposta scritta, valutata dal docente",
        "classroom.edit.bank_question": "Domanda",
        "classroom.edit.new_guideline": "Salvare questa guida allo studio per {name}?",
        "classroom.edit.change_guideline": "Salvare queste modifiche alla guida allo studio di {name}?",
        "classroom.edit.new_quiz": "Creare il quiz «{title}» per {name}? Gli studenti lo vedranno subito.",
        "classroom.edit.change_quiz": "Salvare queste modifiche al quiz «{title}» di {name}?",
        "classroom.edit.new_bank_questions": "Aggiungere queste domande alla banca domande di {name}?",
        "classroom.edit.change_bank_question": "Salvare questa modifica alla banca domande di {name}?",
        "api.content_required": "Il contenuto è obbligatorio",
        "api.invalid_channels_config": "Configurazione dei canali non valida",
        "api.partner_already_exists": "Il partner '{name}' esiste già",
        "api.partner_not_found": "Partner non trovato",
        "api.partner_not_found_or_not_running": "Partner non trovato o non in esecuzione",
        "api.partner_not_running": "Il partner non è in esecuzione",
        "api.partner_stopped_start_required": (
            "Il partner è arrestato. Avvialo prima di iniziare a chattare."
        ),
        "api.persona_already_exists": "La persona esiste già: {name}",
        "api.persona_name_required": "Il nome della persona è obbligatorio",
        "api.persona_not_found": "Persona non trovata: {name}",
        "api.soul_already_exists": "La personalità '{name}' esiste già",
        "api.soul_content_empty": "Il contenuto personalizzato della personalità è vuoto",
        "api.soul_library_not_found": "Personalità '{name}' non trovata nella libreria",
        "api.soul_not_found": "Personalità non trovata",
        "api.tool_not_found": "Strumento '{name}' non trovato",
        "cli_apps.abi_mismatch": (
            "L’applicazione CLI {app!r} è stata installata per {installed}, ma questo runtime "
            "usa {current}. Un amministratore deve reinstallare l’applicazione."
        ),
        "cli_apps.args_required": (
            "{tool} richiede un array 'args' — un argomento della riga di comando per elemento."
        ),
        "cli_apps.entry_admin_only": (
            "Le applicazioni CLI vengono installate da un amministratore; chiedi al tuo "
            "amministratore di aggiungere questa applicazione."
        ),
        "cli_apps.install_in_progress": "Questa applicazione è già in fase di installazione.",
        "cli_apps.not_in_catalog": "Nessuna applicazione CLI denominata {id!r} nel catalogo.",
        "cli_apps.not_installed": (
            "L’applicazione CLI {app!r} non è più installata in questa distribuzione."
        ),
        "cli_apps.still_running": "{app} è ancora in esecuzione ({seconds} s)",
        "mcp.configure_command_or_url": ("Server {name!r}: configura un comando (stdio) o un URL."),
        "mcp.configure_before_testing": (
            "Configura un comando (stdio) o un URL prima di eseguire il test."
        ),
        "mcp.server_error": "Server {name!r}: {error}",
        "mcp.server_missing": "Nessun server denominato {name!r} nel tuo elenco.",
        "mcp.not_oauth": ("Questo server non utilizza OAuth; fornisci invece una credenziale."),
        "mcp.oauth_callback_incomplete": "La risposta di autorizzazione era incompleta.",
        "mcp.oauth_callback_unknown": (
            "Questa autorizzazione è scaduta o è già stata completata. Riavvia la procedura."
        ),
        "mcp.oauth_done": "Autorizzazione completata. Puoi chiudere questa scheda.",
        "mcp.oauth_failed": "Autorizzazione non riuscita.",
        "mcp.catalog_entry_missing": "Nessun servizio MCP denominato {id!r} nel catalogo.",
        "mcp.entry_admin_only": (
            "Questo servizio viene eseguito come comando locale e può essere aggiunto solo "
            "da un amministratore."
        ),
        "mcp.tool_not_available": (
            "Questo strumento non è disponibile in questa chat. Possono essere chiamati solo gli "
            "strumenti elencati nel prompt."
        ),
        "sandbox.command_blocked": (
            "Errore: comando bloccato dalla protezione di sicurezza (pattern pericoloso)."
        ),
        "sandbox.disabled_for_account": "L’esecuzione del codice è disabilitata per il tuo account.",
        "sandbox.no_backend": "Nessun backend sandbox disponibile",
    },
    "tr": {
        "classroom.edit.save": "Kaydet",
        "classroom.edit.cancel": "İptal",
        "classroom.edit.question": "Soru {number}",
        "classroom.edit.points": "puan: {points}",
        "classroom.edit.correct": "Doğru cevap",
        "classroom.edit.written": "Yazılı cevap, öğretmen değerlendirir",
        "classroom.edit.bank_question": "Soru",
        "classroom.edit.new_guideline": "Bu çalışma rehberi {name} için kaydedilsin mi?",
        "classroom.edit.change_guideline": "{name} çalışma rehberindeki bu değişiklikler kaydedilsin mi?",
        "classroom.edit.new_quiz": "{name} için “{title}” testi oluşturulsun mu? Öğrenciler hemen görecek.",
        "classroom.edit.change_quiz": "{name} sınıfındaki “{title}” testinin değişiklikleri kaydedilsin mi?",
        "classroom.edit.new_bank_questions": "Bu sorular {name} soru bankasına eklensin mi?",
        "classroom.edit.change_bank_question": "{name} soru bankasındaki bu değişiklik kaydedilsin mi?",
        "api.content_required": "İçerik gereklidir",
        "api.invalid_channels_config": "Geçersiz kanal yapılandırması",
        "api.partner_already_exists": "'{name}' adlı partner zaten var",
        "api.partner_not_found": "Partner bulunamadı",
        "api.partner_not_found_or_not_running": "Partner bulunamadı veya çalışmıyor",
        "api.partner_not_running": "Partner çalışmıyor",
        "api.partner_stopped_start_required": "Partner durdurulmuş. Sohbete başlamadan önce başlatın.",
        "api.persona_already_exists": "Kişilik zaten var: {name}",
        "api.persona_name_required": "Kişilik adı gereklidir",
        "api.persona_not_found": "Kişilik bulunamadı: {name}",
        "api.soul_already_exists": "'{name}' adlı kişilik zaten var",
        "api.soul_content_empty": "Özel kişilik içeriği boş",
        "api.soul_library_not_found": "'{name}' adlı kişilik kitaplıkta bulunamadı",
        "api.soul_not_found": "Kişilik bulunamadı",
        "api.tool_not_found": "'{name}' aracı bulunamadı",
        "cli_apps.abi_mismatch": "{app!r} CLI uygulaması {installed} için kurulmuş, ancak bu çalışma zamanı {current} kullanıyor. Bir yöneticinin uygulamayı yeniden kurması gerekiyor.",
        "cli_apps.args_required": "{tool} bir 'args' dizisi gerektirir — her öğede bir komut satırı argümanı olmalıdır.",
        "cli_apps.entry_admin_only": "CLI uygulamalarını bir yönetici kurar; bu uygulamayı eklemesini yöneticinizden isteyin.",
        "cli_apps.install_in_progress": "Bu uygulama zaten kuruluyor.",
        "cli_apps.not_in_catalog": "Katalogda {id!r} adlı CLI uygulaması yok.",
        "cli_apps.not_installed": "{app!r} CLI uygulaması artık bu dağıtımda kurulu değil.",
        "cli_apps.still_running": "{app} hâlâ çalışıyor ({seconds} sn)",
        "mcp.configure_command_or_url": "{name!r} sunucusu: bir komut (stdio) veya URL yapılandırın.",
        "mcp.configure_before_testing": "Test etmeden önce bir komut (stdio) veya URL yapılandırın.",
        "mcp.server_error": "{name!r} sunucusu: {error}",
        "mcp.server_missing": "Listenizde {name!r} adlı sunucu yok.",
        "mcp.not_oauth": "Bu sunucu OAuth kullanmıyor; bunun yerine kimlik bilgisi girin.",
        "mcp.oauth_callback_incomplete": "Yetkilendirme yanıtı eksikti.",
        "mcp.oauth_callback_unknown": "Bu yetkilendirmenin süresi dolmuş veya zaten tamamlanmış. Yeniden başlatın.",
        "mcp.oauth_done": "Yetkilendirme tamamlandı. Bu sekmeyi kapatabilirsiniz.",
        "mcp.oauth_failed": "Yetkilendirme başarısız oldu.",
        "mcp.catalog_entry_missing": "Katalogda {id!r} adlı MCP hizmeti yok.",
        "mcp.entry_admin_only": "Bu hizmet yerel bir komut olarak çalışır ve yalnızca bir yönetici tarafından eklenebilir.",
        "mcp.tool_not_available": "Bu araç bu sohbette kullanılamıyor. Yalnızca prompt içinde listelenen araçlar çağrılabilir.",
        "sandbox.command_blocked": "Hata: komut güvenlik denetimi tarafından engellendi (tehlikeli kalıp).",
        "sandbox.disabled_for_account": "Hesabınız için kod çalıştırma devre dışı bırakılmış.",
        "sandbox.no_backend": "Kullanılabilir sandbox arka ucu yok",
    },
    "pt": {
        "classroom.edit.save": "Salvar",
        "classroom.edit.cancel": "Cancelar",
        "classroom.edit.question": "Questão {number}",
        "classroom.edit.points": "pontos: {points}",
        "classroom.edit.correct": "Resposta correta",
        "classroom.edit.written": "Resposta escrita, avaliada pelo professor",
        "classroom.edit.bank_question": "Questão",
        "classroom.edit.new_guideline": "Salvar este guia de estudo para {name}?",
        "classroom.edit.change_guideline": "Salvar estas alterações no guia de estudo de {name}?",
        "classroom.edit.new_quiz": "Criar o quiz “{title}” para {name}? Os alunos o verão imediatamente.",
        "classroom.edit.change_quiz": "Salvar estas alterações no quiz “{title}” de {name}?",
        "classroom.edit.new_bank_questions": "Adicionar estas questões ao banco de questões de {name}?",
        "classroom.edit.change_bank_question": "Salvar esta alteração no banco de questões de {name}?",
        "api.content_required": "o conteúdo é obrigatório",
        "api.invalid_channels_config": "Configuração de canais inválida",
        "api.partner_already_exists": "O parceiro '{name}' já existe",
        "api.partner_not_found": "Parceiro não encontrado",
        "api.partner_not_found_or_not_running": "Parceiro não encontrado ou não está em execução",
        "api.partner_not_running": "Parceiro não está em execução",
        "api.partner_stopped_start_required": "O parceiro está parado. Inicie-o antes de conversar.",
        "api.persona_already_exists": "A persona já existe: {name}",
        "api.persona_name_required": "O nome da persona é obrigatório",
        "api.persona_not_found": "Persona não encontrada: {name}",
        "api.soul_already_exists": "A personalidade '{name}' já existe",
        "api.soul_content_empty": "O conteúdo da personalidade personalizada está vazio",
        "api.soul_library_not_found": "A personalidade '{name}' não foi encontrada na biblioteca",
        "api.soul_not_found": "Personalidade não encontrada",
        "api.tool_not_found": "Ferramenta '{name}' não encontrada",
        "cli_apps.abi_mismatch": "O app de CLI {app!r} foi instalado para {installed}, mas este ambiente é {current}. Um administrador precisa reinstalá-lo.",
        "cli_apps.args_required": "{tool} precisa de uma lista 'args' — um argumento de linha de comando por elemento.",
        "cli_apps.entry_admin_only": "Os aplicativos de linha de comando são instalados por um administrador; peça ao seu administrador para adicionar este.",
        "cli_apps.install_in_progress": "Esse app já está sendo instalado.",
        "cli_apps.not_in_catalog": "Nenhum app de CLI chamado {id!r} no catálogo.",
        "cli_apps.not_installed": "O app de CLI {app!r} não está mais instalado nesta implantação.",
        "cli_apps.still_running": "{app} ainda está em execução ({seconds}s)",
        "mcp.configure_command_or_url": "Servidor {name!r}: configure um comando (stdio) ou uma URL.",
        "mcp.configure_before_testing": "Configure um comando (stdio) ou uma URL antes de testar.",
        "mcp.server_error": "Servidor {name!r}: {error}",
        "mcp.server_missing": "Nenhum servidor chamado {name!r} na sua lista.",
        "mcp.not_oauth": "Este servidor não usa OAuth; forneça uma credencial.",
        "mcp.oauth_callback_incomplete": "A resposta de autorização está incompleta.",
        "mcp.oauth_callback_unknown": "Essa autorização expirou ou já foi concluída. Inicie-a novamente.",
        "mcp.oauth_done": "Autorizado. Você pode fechar esta aba.",
        "mcp.oauth_failed": "Falha na autorização.",
        "mcp.catalog_entry_missing": "Nenhum serviço MCP chamado {id!r} no catálogo.",
        "mcp.entry_admin_only": "Este serviço é executado como um comando local e só pode ser adicionado por um administrador.",
        "mcp.tool_not_available": "Esta ferramenta não está disponível nesta conversa. Apenas as ferramentas listadas no prompt podem ser chamadas.",
        "sandbox.command_blocked": "Erro: comando bloqueado pela proteção de segurança (padrão perigoso).",
        "sandbox.disabled_for_account": "A execução de código está desativada para a sua conta.",
        "sandbox.no_backend": "nenhum backend de ambiente isolado disponível",
    },
    "vi": {
        "classroom.edit.save": "Lưu",
        "classroom.edit.cancel": "Hủy",
        "classroom.edit.question": "Câu {number}",
        "classroom.edit.points": "điểm: {points}",
        "classroom.edit.correct": "Đáp án đúng",
        "classroom.edit.written": "Câu trả lời viết, giáo viên chấm",
        "classroom.edit.bank_question": "Câu hỏi",
        "classroom.edit.new_guideline": "Lưu hướng dẫn học tập này cho lớp {name}?",
        "classroom.edit.change_guideline": "Lưu các thay đổi này trong hướng dẫn học tập của lớp {name}?",
        "classroom.edit.new_quiz": "Tạo bài kiểm tra “{title}” cho lớp {name}? Học sinh sẽ thấy ngay.",
        "classroom.edit.change_quiz": "Lưu các thay đổi này trong bài kiểm tra “{title}” của lớp {name}?",
        "classroom.edit.new_bank_questions": "Thêm các câu hỏi này vào ngân hàng câu hỏi của lớp {name}?",
        "classroom.edit.change_bank_question": "Lưu thay đổi này trong ngân hàng câu hỏi của lớp {name}?",
        "api.content_required": "Cần nhập nội dung",
        "api.invalid_channels_config": "Cấu hình kênh không hợp lệ",
        "api.partner_already_exists": "Đã có Bạn đồng hành tên '{name}'",
        "api.partner_not_found": "Không tìm thấy Bạn đồng hành",
        "api.partner_not_found_or_not_running": "Không tìm thấy Bạn đồng hành hoặc Bạn đồng hành chưa chạy",
        "api.partner_not_running": "Bạn đồng hành chưa chạy",
        "api.partner_stopped_start_required": "Bạn đồng hành đang dừng. Hãy khởi động trước khi trò chuyện.",
        "api.persona_already_exists": "Đã có phong cách tên {name}",
        "api.persona_name_required": "Cần nhập tên phong cách",
        "api.persona_not_found": "Không tìm thấy phong cách: {name}",
        "api.soul_already_exists": "Đã có Tâm tính tên '{name}'",
        "api.soul_content_empty": "Nội dung Tâm tính tùy chỉnh đang trống",
        "api.soul_library_not_found": "Không tìm thấy Tâm tính '{name}' trong thư viện",
        "api.soul_not_found": "Không tìm thấy Tâm tính",
        "api.tool_not_found": "Không tìm thấy công cụ '{name}'",
        "cli_apps.abi_mismatch": "Ứng dụng CLI {app!r} được cài cho {installed} nhưng môi trường hiện tại là {current}. Quản trị viên cần cài lại ứng dụng này.",
        "cli_apps.args_required": "{tool} cần mảng 'args', mỗi phần tử là một đối số dòng lệnh.",
        "cli_apps.entry_admin_only": "Ứng dụng CLI do quản trị viên cài đặt. Hãy nhờ quản trị viên thêm ứng dụng này.",
        "cli_apps.install_in_progress": "Ứng dụng này đang được cài đặt.",
        "cli_apps.not_in_catalog": "Không có ứng dụng CLI nào tên {id!r} trong danh mục.",
        "cli_apps.not_installed": "Ứng dụng CLI {app!r} không còn được cài trên hệ thống này.",
        "cli_apps.still_running": "{app} vẫn đang chạy ({seconds} giây)",
        "mcp.configure_command_or_url": "Máy chủ {name!r}: hãy cấu hình lệnh (stdio) hoặc url.",
        "mcp.configure_before_testing": "Hãy cấu hình lệnh (stdio) hoặc url trước khi kiểm tra.",
        "mcp.server_error": "Máy chủ {name!r}: {error}",
        "mcp.server_missing": "Không có máy chủ nào tên {name!r} trong danh sách của bạn.",
        "mcp.not_oauth": "Máy chủ này không dùng OAuth. Hãy cung cấp thông tin xác thực.",
        "mcp.oauth_callback_incomplete": "Phản hồi cấp quyền không đầy đủ.",
        "mcp.oauth_callback_unknown": "Yêu cầu cấp quyền đã hết hạn hoặc đã hoàn tất. Hãy bắt đầu lại.",
        "mcp.oauth_done": "Đã cấp quyền. Bạn có thể đóng thẻ này.",
        "mcp.oauth_failed": "Cấp quyền không thành công.",
        "mcp.catalog_entry_missing": "Không có dịch vụ MCP nào tên {id!r} trong danh mục.",
        "mcp.entry_admin_only": "Dịch vụ này chạy bằng lệnh trên máy chủ và chỉ quản trị viên mới có thể thêm.",
        "mcp.tool_not_available": "Công cụ này không dùng được trong cuộc trò chuyện này. Chỉ có thể gọi các công cụ được liệt kê trong prompt.",
        "sandbox.command_blocked": "Lỗi: lệnh đã bị chặn vì lý do an toàn (mẫu lệnh nguy hiểm).",
        "sandbox.disabled_for_account": "Tài khoản của bạn không được phép chạy mã.",
        "sandbox.no_backend": "không có môi trường sandbox nào khả dụng",
    },
    "en": {
        "classroom.edit.save": "Save",
        "classroom.edit.cancel": "Cancel",
        "classroom.edit.question": "Question {number}",
        "classroom.edit.points": "points: {points}",
        "classroom.edit.correct": "Correct answer",
        "classroom.edit.written": "Written answer, graded by the teacher",
        "classroom.edit.bank_question": "Question",
        "classroom.edit.new_guideline": "Save this study guideline for {name}?",
        "classroom.edit.change_guideline": "Save these changes to the study guideline of {name}?",
        "classroom.edit.new_quiz": "Create the quiz “{title}” for {name}? Students see it right away.",
        "classroom.edit.change_quiz": "Save these changes to the quiz “{title}” of {name}?",
        "classroom.edit.new_bank_questions": "Add these questions to the question bank of {name}?",
        "classroom.edit.change_bank_question": "Save this change to the question bank of {name}?",
        "api.content_required": "content is required",
        "api.invalid_channels_config": "Invalid channels config",
        "api.partner_already_exists": "Partner '{name}' already exists",
        "api.partner_not_found": "Partner not found",
        "api.partner_not_found_or_not_running": "Partner not found or not running",
        "api.partner_not_running": "Partner not running",
        "api.partner_stopped_start_required": "Partner is stopped. Start it before chatting.",
        "api.persona_already_exists": "Persona already exists: {name}",
        "api.persona_name_required": "Persona name is required",
        "api.persona_not_found": "Persona not found: {name}",
        "api.soul_already_exists": "Soul '{name}' already exists",
        "api.soul_content_empty": "Custom soul content is empty",
        "api.soul_library_not_found": "Soul '{name}' not found in library",
        "api.soul_not_found": "Soul not found",
        "api.tool_not_found": "Tool '{name}' not found",
        "cli_apps.abi_mismatch": (
            "The CLI app {app!r} was installed for {installed} but this runtime is "
            "{current}. An administrator needs to reinstall it."
        ),
        "cli_apps.args_required": (
            "{tool} needs an 'args' array — one command-line argument per element."
        ),
        "cli_apps.entry_admin_only": (
            "CLI apps are installed by an administrator; ask yours to add this one."
        ),
        "cli_apps.install_in_progress": "That app is already being installed.",
        "cli_apps.not_in_catalog": "No CLI app named {id!r} in the catalog.",
        "cli_apps.not_installed": (
            "The CLI app {app!r} is not installed on this deployment any more."
        ),
        "cli_apps.still_running": "{app} is still running ({seconds}s)",
        "mcp.configure_command_or_url": "Server {name!r}: configure either a command (stdio) or a url.",
        "mcp.configure_before_testing": "Configure either a command (stdio) or a url before testing.",
        "mcp.server_error": "Server {name!r}: {error}",
        "mcp.server_missing": "No server named {name!r} in your list.",
        "mcp.not_oauth": "This server does not use OAuth; give it a credential instead.",
        "mcp.oauth_callback_incomplete": "The authorization response was incomplete.",
        "mcp.oauth_callback_unknown": "That authorization has expired or already completed. Start it again.",
        "mcp.oauth_done": "Authorized. You can close this tab.",
        "mcp.oauth_failed": "Authorization failed.",
        "mcp.catalog_entry_missing": "No MCP service named {id!r} in the catalog.",
        "mcp.entry_admin_only": (
            "This service runs as a local command and can only be added by an administrator."
        ),
        "mcp.tool_not_available": (
            "This tool is not available in this conversation. "
            "Only the tools listed in the prompt can be called."
        ),
        "sandbox.command_blocked": "Error: command blocked by safety guard (dangerous pattern).",
        "sandbox.disabled_for_account": "Code execution is disabled for your account.",
        "sandbox.no_backend": "no sandbox backend available",
    },
    "zh": {
        "classroom.edit.save": "保存",
        "classroom.edit.cancel": "取消",
        "classroom.edit.question": "第 {number} 题",
        "classroom.edit.points": "分值：{points}",
        "classroom.edit.correct": "正确答案",
        "classroom.edit.written": "书面作答，由教师评分",
        "classroom.edit.bank_question": "题目",
        "classroom.edit.new_guideline": "为 {name} 保存这份学习指南？",
        "classroom.edit.change_guideline": "保存对 {name} 学习指南的这些更改？",
        "classroom.edit.new_quiz": "为 {name} 创建测验“{title}”？学生会立即看到。",
        "classroom.edit.change_quiz": "保存对 {name} 测验“{title}”的这些更改？",
        "classroom.edit.new_bank_questions": "将这些题目添加到 {name} 的题库？",
        "classroom.edit.change_bank_question": "保存对 {name} 题库的这项更改？",
        "api.content_required": "content 不能为空",
        "api.invalid_channels_config": "渠道配置无效",
        "api.partner_already_exists": "伙伴 '{name}' 已存在",
        "api.partner_not_found": "未找到伙伴",
        "api.partner_not_found_or_not_running": "未找到伙伴或伙伴未运行",
        "api.partner_not_running": "伙伴未运行",
        "api.partner_stopped_start_required": "伙伴已停止。请先启动后再聊天。",
        "api.persona_already_exists": "Persona 已存在：{name}",
        "api.persona_name_required": "Persona 名称不能为空",
        "api.persona_not_found": "未找到 Persona：{name}",
        "api.soul_already_exists": "Soul '{name}' 已存在",
        "api.soul_content_empty": "自定义 soul 内容为空",
        "api.soul_library_not_found": "素材库中未找到 soul '{name}'",
        "api.soul_not_found": "未找到 soul",
        "api.tool_not_found": "未找到工具 '{name}'",
        "cli_apps.abi_mismatch": (
            "CLI 应用 {app!r} 是为 {installed} 安装的，当前运行环境是 {current}，需要管理员重新安装。"
        ),
        "cli_apps.args_required": "{tool} 需要 args 数组：每个命令行参数占一个元素。",
        "cli_apps.entry_admin_only": "CLI 应用由管理员安装，请联系管理员添加。",
        "cli_apps.install_in_progress": "该应用正在安装中。",
        "cli_apps.not_in_catalog": "目录中没有名为 {id!r} 的 CLI 应用。",
        "cli_apps.not_installed": "CLI 应用 {app!r} 已不在本部署中。",
        "cli_apps.still_running": "{app} 仍在运行（已 {seconds} 秒）",
        "mcp.configure_command_or_url": "服务器 {name!r}：请配置 command（stdio）或 url。",
        "mcp.configure_before_testing": "测试前请先配置 command（stdio）或 url。",
        "mcp.server_error": "服务器 {name!r}：{error}",
        "mcp.server_missing": "你的列表中没有名为 {name!r} 的服务器。",
        "mcp.not_oauth": "该服务器不使用 OAuth，请改为填写凭据。",
        "mcp.oauth_callback_incomplete": "授权回调信息不完整。",
        "mcp.oauth_callback_unknown": "该授权已过期或已完成，请重新发起。",
        "mcp.oauth_done": "已授权，可以关闭此页。",
        "mcp.oauth_failed": "授权失败。",
        "mcp.catalog_entry_missing": "目录中没有名为 {id!r} 的 MCP 服务。",
        "mcp.entry_admin_only": "该服务以本地命令方式运行，只能由管理员添加。",
        "mcp.tool_not_available": "该工具在本次对话中不可用，只能调用提示中列出的工具。",
        "sandbox.command_blocked": "错误：命令被安全防护拦截（匹配危险模式）。",
        "sandbox.disabled_for_account": "你的账号已禁用代码执行。",
        "sandbox.no_backend": "没有可用的沙箱后端",
    },
    "zh-tw": {
        "classroom.edit.save": "儲存",
        "classroom.edit.cancel": "取消",
        "classroom.edit.question": "第 {number} 題",
        "classroom.edit.points": "配分：{points}",
        "classroom.edit.correct": "正確答案",
        "classroom.edit.written": "書面作答，由教師評分",
        "classroom.edit.bank_question": "題目",
        "classroom.edit.new_guideline": "為 {name} 儲存這份學習指南？",
        "classroom.edit.change_guideline": "儲存對 {name} 學習指南的這些變更？",
        "classroom.edit.new_quiz": "為 {name} 建立測驗「{title}」？學生會立即看到。",
        "classroom.edit.change_quiz": "儲存對 {name} 測驗「{title}」的這些變更？",
        "classroom.edit.new_bank_questions": "將這些題目加入 {name} 的題庫？",
        "classroom.edit.change_bank_question": "儲存對 {name} 題庫的這項變更？",
        "api.content_required": "content 不能為空",
        "api.invalid_channels_config": "頻道設定無效",
        "api.partner_already_exists": "夥伴 '{name}' 已存在",
        "api.partner_not_found": "找不到夥伴",
        "api.partner_not_found_or_not_running": "找不到夥伴或夥伴未執行",
        "api.partner_not_running": "夥伴未執行",
        "api.partner_stopped_start_required": "夥伴已停止。請先啟動後再開始對話。",
        "api.persona_already_exists": "Persona 已存在：{name}",
        "api.persona_name_required": "Persona 名稱不能為空",
        "api.persona_not_found": "找不到 Persona：{name}",
        "api.soul_already_exists": "Soul '{name}' 已存在",
        "api.soul_content_empty": "自訂 soul 內容為空",
        "api.soul_library_not_found": "資源庫中找不到 soul '{name}'",
        "api.soul_not_found": "找不到 soul",
        "api.tool_not_found": "找不到工具 '{name}'",
        "cli_apps.abi_mismatch": (
            "CLI 應用程式 {app!r} 是為 {installed} 安裝的，目前執行環境為 {current}，需要管理員重新安裝。"
        ),
        "cli_apps.args_required": "{tool} 需要 args 陣列：每個命令列參數佔一個元素。",
        "cli_apps.entry_admin_only": "CLI 應用程式由管理員安裝，請聯絡管理員新增。",
        "cli_apps.install_in_progress": "該應用程式正在安裝中。",
        "cli_apps.not_in_catalog": "目錄中沒有名為 {id!r} 的 CLI 應用程式。",
        "cli_apps.not_installed": "CLI 應用程式 {app!r} 已不在本部署中。",
        "cli_apps.still_running": "{app} 仍在執行中（已 {seconds} 秒）",
        "mcp.configure_command_or_url": "伺服器 {name!r}：請設定 command（stdio）或 url。",
        "mcp.configure_before_testing": "測試前請先設定 command（stdio）或 url。",
        "mcp.server_error": "伺服器 {name!r}：{error}",
        "mcp.server_missing": "你的清單中沒有名為 {name!r} 的伺服器。",
        "mcp.not_oauth": "該伺服器不使用 OAuth，請改為填寫憑證。",
        "mcp.oauth_callback_incomplete": "授權回呼資訊不完整。",
        "mcp.oauth_callback_unknown": "該授權已過期或已完成，請重新發起。",
        "mcp.oauth_done": "已完成授權，可以關閉此分頁。",
        "mcp.oauth_failed": "授權失敗。",
        "mcp.catalog_entry_missing": "目錄中沒有名為 {id!r} 的 MCP 服務。",
        "mcp.entry_admin_only": "該服務以本機命令方式執行，只能由管理員新增。",
        "mcp.tool_not_available": "該工具在本次對話中無法使用，只能呼叫提示中列出的工具。",
        "sandbox.command_blocked": "錯誤：命令被安全防護攔截（符合危險模式）。",
        "sandbox.disabled_for_account": "你的帳號已停用程式碼執行。",
        "sandbox.no_backend": "沒有可用的沙箱後端",
    },
    "fr": {
        "classroom.edit.save": "Enregistrer",
        "classroom.edit.cancel": "Annuler",
        "classroom.edit.question": "Question {number}",
        "classroom.edit.points": "points : {points}",
        "classroom.edit.correct": "Bonne réponse",
        "classroom.edit.written": "Réponse écrite, notée par l’enseignant",
        "classroom.edit.bank_question": "Question",
        "classroom.edit.new_guideline": "Enregistrer ce guide d’étude pour {name} ?",
        "classroom.edit.change_guideline": "Enregistrer ces modifications du guide d’étude de {name} ?",
        "classroom.edit.new_quiz": "Créer le quiz « {title} » pour {name} ? Les élèves le verront immédiatement.",
        "classroom.edit.change_quiz": "Enregistrer ces modifications du quiz « {title} » de {name} ?",
        "classroom.edit.new_bank_questions": "Ajouter ces questions à la banque de questions de {name} ?",
        "classroom.edit.change_bank_question": "Enregistrer cette modification de la banque de questions de {name} ?",
        "api.content_required": "le contenu est requis",
        "api.invalid_channels_config": "Configuration des canaux invalide",
        "api.partner_already_exists": "Le partenaire « {name} » existe déjà",
        "api.partner_not_found": "Partenaire introuvable",
        "api.partner_not_found_or_not_running": "Partenaire introuvable ou non démarré",
        "api.partner_not_running": "Le partenaire n’est pas démarré",
        "api.partner_stopped_start_required": (
            "Le partenaire est arrêté. Démarrez-le avant de discuter."
        ),
        "api.persona_already_exists": "Le persona existe déjà : {name}",
        "api.persona_name_required": "Le nom du persona est requis",
        "api.persona_not_found": "Persona introuvable : {name}",
        "api.soul_already_exists": "Le soul « {name} » existe déjà",
        "api.soul_content_empty": "Le contenu personnalisé du soul est vide",
        "api.soul_library_not_found": "Soul « {name} » introuvable dans la bibliothèque",
        "api.soul_not_found": "Soul introuvable",
        "api.tool_not_found": "Outil « {name} » introuvable",
        "cli_apps.abi_mismatch": (
            "L’application CLI {app!r} a été installée pour {installed}, mais ce runtime "
            "est {current}. Un administrateur doit la réinstaller."
        ),
        "cli_apps.args_required": (
            "{tool} nécessite un tableau « args » — un argument de ligne de commande par élément."
        ),
        "cli_apps.entry_admin_only": (
            "Les applications CLI sont installées par un administrateur ; "
            "demandez-lui d’ajouter celle-ci."
        ),
        "cli_apps.install_in_progress": "Cette application est déjà en cours d’installation.",
        "cli_apps.not_in_catalog": "Aucune application CLI nommée {id!r} dans le catalogue.",
        "cli_apps.not_installed": (
            "L’application CLI {app!r} n’est plus installée sur ce déploiement."
        ),
        "cli_apps.still_running": "{app} est toujours en cours d’exécution ({seconds} s)",
        "mcp.configure_command_or_url": (
            "Serveur {name!r} : configurez soit une command (stdio), soit une url."
        ),
        "mcp.configure_before_testing": (
            "Configurez une command (stdio) ou une url avant de tester."
        ),
        "mcp.server_error": "Serveur {name!r} : {error}",
        "mcp.server_missing": "Aucun serveur nommé {name!r} dans votre liste.",
        "mcp.not_oauth": ("Ce serveur n’utilise pas OAuth ; fournissez-lui plutôt un identifiant."),
        "mcp.oauth_callback_incomplete": "La réponse d’autorisation est incomplète.",
        "mcp.oauth_callback_unknown": (
            "Cette autorisation a expiré ou est déjà terminée. Recommencez."
        ),
        "mcp.oauth_done": "Autorisé. Vous pouvez fermer cet onglet.",
        "mcp.oauth_failed": "L’autorisation a échoué.",
        "mcp.catalog_entry_missing": "Aucun service MCP nommé {id!r} dans le catalogue.",
        "mcp.entry_admin_only": (
            "Ce service s’exécute comme commande locale et ne peut être ajouté que "
            "par un administrateur."
        ),
        "mcp.tool_not_available": (
            "Cet outil n’est pas disponible dans cette conversation. Seuls les outils "
            "listés dans l’invite peuvent être appelés."
        ),
        "sandbox.command_blocked": (
            "Erreur : commande bloquée par le garde-fou de sécurité (motif dangereux)."
        ),
        "sandbox.disabled_for_account": "L’exécution de code est désactivée pour votre compte.",
        "sandbox.no_backend": "aucun backend de bac à sable disponible",
    },
    "hu": {
        "classroom.edit.save": "Mentés",
        "classroom.edit.cancel": "Mégse",
        "classroom.edit.question": "{number}. kérdés",
        "classroom.edit.points": "pontszám: {points}",
        "classroom.edit.correct": "Helyes válasz",
        "classroom.edit.written": "Írásbeli válasz, a tanár értékeli",
        "classroom.edit.bank_question": "Kérdés",
        "classroom.edit.new_guideline": "Menti ezt a tanulási útmutatót a(z) {name} osztálynak?",
        "classroom.edit.change_guideline": "Menti a(z) {name} osztály tanulási útmutatójának módosításait?",
        "classroom.edit.new_quiz": "Létrehozza a(z) „{title}” kvízt a(z) {name} osztálynak? A tanulók azonnal látni fogják.",
        "classroom.edit.change_quiz": "Menti a(z) {name} osztály „{title}” kvízének módosításait?",
        "classroom.edit.new_bank_questions": "Hozzáadja ezeket a kérdéseket a(z) {name} osztály kérdésbankjához?",
        "classroom.edit.change_bank_question": "Menti ezt a módosítást a(z) {name} osztály kérdésbankjában?",
        "api.content_required": "a tartalom kötelező",
        "api.invalid_channels_config": "Érvénytelen csatornabeállítás",
        "api.partner_already_exists": "'{name}' nevű partner már létezik",
        "api.partner_not_found": "A partner nem található",
        "api.partner_not_found_or_not_running": "A partner nem található vagy nem fut",
        "api.partner_not_running": "A partner nem fut",
        "api.partner_stopped_start_required": "A partner le van állítva. Beszélgetés előtt indítsa el.",
        "api.persona_already_exists": "A persona már létezik: {name}",
        "api.persona_name_required": "A persona neve kötelező",
        "api.persona_not_found": "A persona nem található: {name}",
        "api.soul_already_exists": "A(z) '{name}' soul már létezik",
        "api.soul_content_empty": "Az egyéni soul tartalma üres",
        "api.soul_library_not_found": "A(z) '{name}' soul nem található a könyvtárban",
        "api.soul_not_found": "A soul nem található",
        "api.tool_not_found": "A(z) '{name}' eszköz nem található",
        "cli_apps.abi_mismatch": (
            "A(z) {app!r} CLI-alkalmazás {installed} rendszerre települt, de ez a futókörnyezet "
            "{current}. A rendszergazdának újra kell telepítenie."
        ),
        "cli_apps.args_required": (
            "{tool} egy 'args' tömböt vár — elemenként egy parancssori argumentumot."
        ),
        "cli_apps.entry_admin_only": (
            "A CLI-alkalmazásokat a rendszergazda telepíti; kérje meg, hogy adja hozzá ezt is."
        ),
        "cli_apps.install_in_progress": "Ez az alkalmazás már telepítés alatt áll.",
        "cli_apps.not_in_catalog": "Nincs {id!r} nevű CLI-alkalmazás a katalógusban.",
        "cli_apps.not_installed": (
            "A(z) {app!r} CLI-alkalmazás már nincs telepítve ezen a telepítésen."
        ),
        "cli_apps.still_running": "{app} még fut ({seconds} s)",
        "mcp.configure_command_or_url": "{name!r} kiszolgáló: állítson be vagy egy parancsot (stdio), vagy egy url-t.",
        "mcp.configure_before_testing": "Tesztelés előtt állítson be vagy egy parancsot (stdio), vagy egy url-t.",
        "mcp.server_error": "{name!r} kiszolgáló: {error}",
        "mcp.server_missing": "Nincs {name!r} nevű kiszolgáló a listáján.",
        "mcp.not_oauth": "Ez a kiszolgáló nem használ OAuth-ot; adjon meg inkább egy hitelesítő adatot.",
        "mcp.oauth_callback_incomplete": "Az engedélyezési válasz hiányos volt.",
        "mcp.oauth_callback_unknown": "Ez az engedélyezés lejárt vagy már befejeződött. Indítsa újra.",
        "mcp.oauth_done": "Engedélyezve. Bezárhatja ezt a lapot.",
        "mcp.oauth_failed": "Az engedélyezés nem sikerült.",
        "mcp.catalog_entry_missing": "Nincs {id!r} nevű MCP-szolgáltatás a katalógusban.",
        "mcp.entry_admin_only": (
            "Ez a szolgáltatás helyi parancsként fut, ezért csak rendszergazda adhatja hozzá."
        ),
        "mcp.tool_not_available": (
            "Ez az eszköz ebben a beszélgetésben nem érhető el. "
            "Csak a promptban felsorolt eszközök hívhatók."
        ),
        "sandbox.command_blocked": "Hiba: a parancsot a biztonsági őr blokkolta (veszélyes minta).",
        "sandbox.disabled_for_account": "A kódvégrehajtás ki van kapcsolva az Ön fiókjában.",
        "sandbox.no_backend": "nincs elérhető sandbox-háttér",
    },
}


def current_language(default: str = "en") -> str:
    try:
        from deeptutor.services.settings.interface_settings import get_ui_language

        return _parse_language(get_ui_language(default=default))
    except Exception:
        return _parse_language(default)


def t(key: str, default: str = "", *, language: str | None = None, **kwargs: Any) -> str:
    lang = _parse_language(language) if language else current_language()
    text = _MESSAGES.get(lang, {}).get(key) or _MESSAGES["en"].get(key) or default
    if kwargs:
        try:
            return text.format(**kwargs)
        except (KeyError, IndexError, ValueError):
            return text
    return text


__all__ = ["current_language", "t"]
