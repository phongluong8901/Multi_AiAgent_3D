pub mod backend;
pub mod core;

use tauri::Manager;

use crate::backend::automation_desktop::{
    auto_chat_app_send_message, auto_com_action, auto_focus_window, auto_launch_app_with_hooks,
    auto_mouse_click, auto_press_hotkey, auto_scroll, auto_som_snapshot, auto_type_text,
    auto_uia_invoke, auto_uia_set_value, auto_uia_snapshot, cdp_action, cdp_dom_snapshot,
    cdp_launch_debug_chrome, cdp_list_tabs,
};
use crate::backend::cloud_hub::{
    cloud_check_hub_health, cloud_create_mobile_pair_url, cloud_delete_community_skill,
    cloud_get_auth_status, cloud_get_chat_sse_url, cloud_get_config, cloud_google_login,
    cloud_google_logout, cloud_install_community_skill, cloud_list_community_skills,
    cloud_open_web_companion, cloud_publish_pack_skill, cloud_publish_skill, cloud_save_config,
    cloud_sync_chat_pull, cloud_sync_chat_push, cloud_sync_chat_stream_chunk,
    cloud_sync_cognitive_memory, cloud_toggle_star_skill,
};
use crate::backend::cognitive_memory::{
    cog_build_context, cog_consolidate_sleep, cog_delete_fact, cog_learn_from_turn,
    cog_list_fact_conflicts, cog_record_tool_outcome, cog_upsert_fact, cog_upsert_rule,
    ws_session_append, ws_session_create, ws_session_delete, ws_session_list, ws_session_load,
};
use crate::backend::desktop_icons::{
    begin_desktop_icon_drag, end_desktop_icon_drag, list_desktop_icons, move_desktop_icon,
    place_desktop_icon,
};
use crate::backend::edge_tts::{
    fetch_book_url_text, fetch_edge_neural_tts_audio, get_piper_tts_status,
    install_piper_offline_tts, synthesize_piper_local_tts,
};
use crate::backend::live_web_apps::{
    live_app_delete, live_app_get_source, live_app_history_count, live_app_list,
    live_app_open_folder, live_app_open_native_window, live_app_publish, live_app_rollback,
};
use crate::backend::llm::{
    ask_gemini, ask_gemini_vision, ask_ollama, ask_ollama_stream, embed_ollama, list_ollama_models,
    save_gemini_api_key_env,
};
use crate::backend::llm_router::{
    ask_9router, ask_9router_agent, router_add_api_keys, router_cancel_active_turn,
    router_clear_prompt_cache, router_delete_api_key, router_get_status, router_get_telemetry,
    router_reload_pool, router_set_strategy, router_test_api_key, transcribe_audio_9router,
    vault_delete_web_credential, vault_list_web_credentials, vault_save_web_credential,
    RouterState,
};
use crate::backend::memory::{
    auto_rule_delete, auto_rule_list, auto_rule_mark_ran, auto_rule_toggle, auto_rule_upsert,
    clipboard_history_add, clipboard_history_clear, clipboard_history_list,
    get_avatar_studio_config, init_memory_state, long_memory_delete, long_memory_list,
    long_memory_toggle, long_memory_upsert, macro_delete, macro_list, macro_upsert,
    memory_clear_all, memory_clear_chat_history, memory_delete_profile,
    memory_get_daily_summary, memory_get_insights, memory_get_recent_chats, memory_log_activity,
    memory_record_feedback, memory_save_chat, memory_save_daily_summary, memory_save_embedding,
    memory_save_profile, memory_scan_browser_history, memory_search_hybrid,
    memory_search_similar, save_avatar_studio_config, schedule_note_add, schedule_note_clear_all,
    schedule_note_delete, schedule_note_list, schedule_note_mark_triggered,
    schedule_note_toggle_done, english_lab_memory, english_review_card, vocab_delete_word, vocab_list_words, vocab_record_review,
    vocab_save_word, vocab_toggle_star,
};
use crate::backend::notification::{
    clear_notification_history, get_notification_history, get_notification_settings,
    post_notification, save_notification_settings, scan_active_windows_apps, test_notification,
    NotificationState,
};
use crate::backend::p2p::{
    p2p_disconnect, p2p_emergency_release, p2p_get_status, p2p_open_firewall_port,
    p2p_poll_remote_frame, p2p_push_deck_stream_chunk, p2p_regenerate_room,
    p2p_request_handshake, p2p_respond_handshake, p2p_scan_local_peers, p2p_send_packet,
    p2p_send_remote_command, p2p_start_sim_peer, P2pState,
};
use crate::backend::pc_control::{
    analyze_ingested_file, capture_and_encode_screenshot, check_git_status, compare_tabular_files, control_media,
    deep_system_control, execute_dropzone_action, get_clipboard_text, hardware_action,
    inspect_dropped_file, lock_pc_screen, manage_ports, manage_processes, ocr_latest_screenshot,
    ocr_screen_region,
    open_latest_screenshot, open_local_file_or_search, open_web_or_app,
    save_sticky_note_to_desktop, set_clipboard_text, take_screenshot, translate_text_quick,
    trigger_app_hotkey,
};
use crate::backend::mini_screen::{
    mini_screen_capture_window, mini_screen_capture_windows_batch, mini_screen_control_web,
    mini_screen_focus_window, mini_screen_list_windows, mini_screen_open_web,
    mini_screen_restore_all_stealth, mini_screen_set_stealth, MiniScreenState,
};
use crate::backend::skyduck::{skyduck_launch, SkyDuckState};
use crate::backend::desktop_flight_core::{
    flight_core_list_clips, flight_core_load_clip, flight_core_reload_config,
    flight_core_run_calibration, flight_core_start, flight_core_step, flight_core_stop,
    DesktopFlightCoreState,
};
use crate::backend::rocket_sim::{
    rocket_sim_launch, rocket_sim_read_desktop_profile, rocket_sim_status, rocket_sim_stop,
    RocketSimState,
};
use crate::backend::skill_evolver_bridge::{
    evolver_activate_version, evolver_delete_skill, evolver_evolve_skill, evolver_get_skill_source,
    evolver_list_skills, evolver_manual_save, workspace_list_outputs, workspace_open_output_file,
    workspace_read_image_data_url, workspace_save_clipboard_image,
};
use crate::backend::skill_pack_adapter::{
    pack_execute_pipeline, pack_execute_skill, pack_get_catalog, pack_get_mcp_pool_status, pack_get_tool_count,
    pack_get_mcp_servers, pack_reload_catalog, pack_restart_mcp_pool, pack_route_skills,
    pack_set_profile, pack_update_mcp_server, SkillPackState,
};
use crate::backend::storage_manager::{
    storage_clean_category, storage_delete_file, storage_open_data_folder, storage_scan_disk_usage,
};
use crate::backend::tarot::{tarot_draw_card, tarot_get_status, tarot_save_ai_reading};
use crate::backend::telemetry::{
    check_bitcoin, check_hardware, check_network, check_weather, fetch_english_tts_audio,
    fetch_english_vocab_cloud_stats, fetch_english_vocab_images, fetch_live_news,
    fetch_real_english_lesson, fetch_vietnamese_tts_audio, get_app_process_metrics,
    get_english_vocab_image_pack_status, search_english_vocab, sync_english_vocab_image_pack,
};
use crate::backend::tool_forge::{
    tool_forge_apply_healed_skill, tool_forge_delete_skill, tool_forge_execute_skill,
    tool_forge_list_skills, tool_forge_run_sandbox, tool_forge_save_skill,
    tool_forge_test_draft_live, tool_forge_toggle_skill, ToolForgeState,
};
use crate::backend::window_control::{
    arrange_desktop_windows, get_desktop_state, get_open_windows, interact_window,
    nudge_cursor_pos, scan_window_frames, set_manual_interactive, set_window_always_on_top,
    update_character_hitbox,
};
use crate::core::hitbox::{spawn_cursor_tracker, HitboxState};
use crate::core::tray::update_app_snow_icon;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let hitbox = HitboxState::new();
    let hitbox_thread = hitbox.clone();
    let hitbox_tray = hitbox.clone();

    tauri::Builder::default()
        .manage(english_drop::EnglishDrop::default())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                if let [path] = paths.as_slice() {
                    window.state::<english_drop::EnglishDrop>().remember(path, window.label());
                }
            }
        })
        .manage(hitbox)
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            let data_dir = app.path().app_data_dir().ok();
            app.manage(init_memory_state(data_dir.clone()));
            app.manage(RouterState::new(data_dir.clone()));
            app.manage(SkillPackState::new(data_dir.clone()));
            let notif_state = NotificationState::new(app.handle().clone(), data_dir);
            app.manage(notif_state);
            let p2p_state = P2pState::new(app.handle().clone());
            app.manage(p2p_state);
            app.manage(ToolForgeState::new());
            app.manage(MiniScreenState::new());
            app.manage(RocketSimState::new());
            app.manage(DesktopFlightCoreState::new());
            app.manage(SkyDuckState::default());
            let _ = crate::core::tray::setup_system_tray(app, hitbox_tray);
            if let Some(window) = app.get_webview_window("main") {
                #[cfg(target_os = "linux")]
                {
                    let _ = window.set_background_color(Some(tauri::window::Color(0, 0, 0, 0)));
                }
                spawn_cursor_tracker(window, hitbox_thread);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            update_character_hitbox,
            set_manual_interactive,
            set_window_always_on_top,
            get_open_windows,
            get_desktop_state,
            nudge_cursor_pos,
            interact_window,
            arrange_desktop_windows,
            scan_window_frames,
            list_desktop_icons,
            move_desktop_icon,
            place_desktop_icon,
            begin_desktop_icon_drag,
            end_desktop_icon_drag,
            check_hardware,
            get_app_process_metrics,
            check_network,
            check_weather,
            check_bitcoin,
            fetch_live_news,
            fetch_real_english_lesson,
            search_english_vocab,
            fetch_english_vocab_cloud_stats,
            fetch_english_vocab_images,
            get_english_vocab_image_pack_status,
            sync_english_vocab_image_pack,
            fetch_english_tts_audio,
            fetch_vietnamese_tts_audio,
            fetch_edge_neural_tts_audio,
            get_piper_tts_status,
            install_piper_offline_tts,
            synthesize_piper_local_tts,
            fetch_book_url_text,
            ask_ollama,
            ask_ollama_stream,
            list_ollama_models,
            ask_gemini,
            ask_gemini_vision,
            save_gemini_api_key_env,
            embed_ollama,
            open_web_or_app,
            open_local_file_or_search,
            control_media,
            take_screenshot,
            capture_and_encode_screenshot,
            get_clipboard_text,
            set_clipboard_text,
            manage_processes,
            save_sticky_note_to_desktop,
            deep_system_control,
            manage_ports,
            check_git_status,
            inspect_dropped_file,
            analyze_ingested_file,
            compare_tabular_files,
            execute_dropzone_action,
            ocr_latest_screenshot,
            ocr_screen_region,
            open_latest_screenshot,
            translate_text_quick,
            hardware_action,
            trigger_app_hotkey,
            lock_pc_screen,
            memory_save_profile,
            memory_delete_profile,
            memory_save_chat,
            memory_get_recent_chats,
            memory_log_activity,
            memory_record_feedback,
            memory_get_insights,
            memory_save_embedding,
            memory_search_hybrid,
            memory_search_similar,
            memory_save_daily_summary,
            memory_get_daily_summary,
            memory_scan_browser_history,
            long_memory_list,
            long_memory_upsert,
            long_memory_toggle,
            long_memory_delete,
            memory_clear_all,
            memory_clear_chat_history,
            schedule_note_list,
            schedule_note_add,
            schedule_note_toggle_done,
            schedule_note_mark_triggered,
            schedule_note_delete,
            schedule_note_clear_all,
            clipboard_history_add,
            clipboard_history_list,
            clipboard_history_clear,
            macro_list,
            macro_upsert,
            macro_delete,
            vocab_save_word,
            vocab_list_words,
            vocab_delete_word,
            english_lab_memory,
            english_drop::english_read_drop,
            english_review_card,
            vocab_record_review,
            vocab_toggle_star,
            get_avatar_studio_config,
            save_avatar_studio_config,
            get_notification_settings,
            save_notification_settings,
            get_notification_history,
            clear_notification_history,
            post_notification,
            test_notification,
            scan_active_windows_apps,
            p2p_get_status,
            p2p_open_firewall_port,
            p2p_poll_remote_frame,
            p2p_push_deck_stream_chunk,
            p2p_regenerate_room,
            p2p_scan_local_peers,
            p2p_request_handshake,
            p2p_respond_handshake,
            p2p_send_packet,
            p2p_send_remote_command,
            p2p_start_sim_peer,
            p2p_disconnect,
            p2p_emergency_release,
            tool_forge_run_sandbox,
            tool_forge_test_draft_live,
            tool_forge_save_skill,
            tool_forge_list_skills,
            tool_forge_delete_skill,
            tool_forge_toggle_skill,
            tool_forge_execute_skill,
            tool_forge_apply_healed_skill,
            tarot_get_status,
            tarot_draw_card,
            tarot_save_ai_reading,
            mini_screen_capture_window,
            mini_screen_capture_windows_batch,
            mini_screen_focus_window,
            mini_screen_open_web,
            mini_screen_control_web,
            mini_screen_list_windows,
            mini_screen_set_stealth,
            mini_screen_restore_all_stealth,
            cloud_get_config,
            cloud_save_config,
            cloud_get_auth_status,
            cloud_check_hub_health,
            cloud_google_login,
            cloud_google_logout,
            cloud_list_community_skills,
            cloud_publish_skill,
            cloud_publish_pack_skill,
            cloud_install_community_skill,
            cloud_delete_community_skill,
            cloud_toggle_star_skill,
            cloud_sync_chat_pull,
            cloud_sync_chat_push,
            cloud_sync_chat_stream_chunk,
            cloud_open_web_companion,
            cloud_get_chat_sse_url,
            cloud_create_mobile_pair_url,
            auto_mouse_click,
            auto_type_text,
            auto_press_hotkey,
            auto_scroll,
            auto_focus_window,
            auto_uia_snapshot,
            auto_uia_invoke,
            auto_uia_set_value,
            auto_launch_app_with_hooks,
            auto_com_action,
            auto_chat_app_send_message,
            auto_som_snapshot,
            cdp_launch_debug_chrome,
            cdp_list_tabs,
            cdp_dom_snapshot,
            cdp_action,
            auto_rule_list,
            auto_rule_upsert,
            auto_rule_toggle,
            auto_rule_delete,
            auto_rule_mark_ran,
            router_get_status,
            router_get_telemetry,
            router_clear_prompt_cache,
            router_reload_pool,
            router_set_strategy,
            router_cancel_active_turn,
            router_add_api_keys,
            router_delete_api_key,
            router_test_api_key,
            ask_9router,
            ask_9router_agent,
            transcribe_audio_9router,
            vault_list_web_credentials,
            vault_save_web_credential,
            vault_delete_web_credential,
            cog_build_context,
            cog_learn_from_turn,
            cog_upsert_fact,
            cog_delete_fact,
            cog_list_fact_conflicts,
            cog_upsert_rule,
            cog_record_tool_outcome,
            cog_consolidate_sleep,
            pack_get_catalog,
            pack_get_tool_count,
            pack_get_mcp_pool_status,
            pack_restart_mcp_pool,
            pack_get_mcp_servers,
            pack_reload_catalog,
            pack_route_skills,
            pack_set_profile,
            pack_update_mcp_server,
            pack_execute_skill,
            pack_execute_pipeline,
            cloud_sync_cognitive_memory,
            ws_session_list,
            ws_session_create,
            ws_session_load,
            ws_session_append,
            ws_session_delete,
            evolver_list_skills,
            evolver_get_skill_source,
            evolver_evolve_skill,
            evolver_manual_save,
            evolver_activate_version,
            evolver_delete_skill,
            workspace_list_outputs,
            workspace_read_image_data_url,
            workspace_save_clipboard_image,
            workspace_open_output_file,
            live_app_publish,
            live_app_get_source,
            live_app_list,
            live_app_open_native_window,
            live_app_delete,
            live_app_history_count,
            live_app_rollback,
            live_app_open_folder,
            update_app_snow_icon,
            storage_scan_disk_usage,
            storage_clean_category,
            storage_delete_file,
            storage_open_data_folder,
            skyduck_launch,
            rocket_sim_launch,
            rocket_sim_read_desktop_profile,
            rocket_sim_status,
            rocket_sim_stop,
            flight_core_start,
            flight_core_step,
            flight_core_stop,
            flight_core_reload_config,
            flight_core_list_clips,
            flight_core_load_clip,
            flight_core_run_calibration
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

mod english_drop;
#[cfg(windows)]
mod english_selection;
