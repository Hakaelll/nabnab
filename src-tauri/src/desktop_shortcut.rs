use std::{sync::mpsc, thread};

pub struct Shortcut {
    pub label: String,
    thread_id: u32,
    worker: Option<thread::JoinHandle<()>>,
}
impl Shortcut {
    pub fn replay(callback: impl Fn() + Send + 'static) -> Result<Self, String> {
        Self::register(
            true,
            &[(0x77, "Ctrl+Shift+F8"), (0x78, "Ctrl+Shift+F9"), (0x79, "Ctrl+Shift+F10")],
            "The replay shortcut is in use by another app. Save from the visible capture control or release Ctrl+Shift+F8, F9 or F10.",
            callback,
        )
    }

    #[cfg(windows)]
    pub fn register(
        shift: bool,
        keys: &'static [(u32, &str)],
        unavailable: &'static str,
        callback: impl Fn() + Send + 'static,
    ) -> Result<Self, String> {
        use windows_sys::Win32::{System::Threading::GetCurrentThreadId, UI::{Input::KeyboardAndMouse::{RegisterHotKey, UnregisterHotKey, MOD_CONTROL, MOD_NOREPEAT, MOD_SHIFT}, WindowsAndMessaging::{GetMessageW, PeekMessageW, MSG, PM_NOREMOVE, WM_HOTKEY}}};
        let (sender, ready) = mpsc::sync_channel(1);
        let worker = thread::spawn(move || {
            let mut message = MSG::default();
            unsafe { PeekMessageW(&mut message, std::ptr::null_mut(), 0, 0, PM_NOREMOVE); }
            let mut label = None;
            for &(key, name) in keys {
                let modifiers = MOD_CONTROL | MOD_NOREPEAT | if shift { MOD_SHIFT } else { 0 };
                if unsafe { RegisterHotKey(std::ptr::null_mut(), 0x4e42, modifiers, key) } != 0 {
                    label = Some(name.to_owned());
                    break;
                }
            }
            let Some(label) = label else { let _ = sender.send(Err(unavailable.to_owned())); return; };
            if sender.send(Ok((unsafe { GetCurrentThreadId() }, label))).is_err() {
                unsafe { UnregisterHotKey(std::ptr::null_mut(), 0x4e42); }
                return;
            }
            while unsafe { GetMessageW(&mut message, std::ptr::null_mut(), 0, 0) } > 0 {
                if message.message == WM_HOTKEY && message.wParam == 0x4e42 { callback(); }
            }
            unsafe { UnregisterHotKey(std::ptr::null_mut(), 0x4e42); }
        });
        let (thread_id, label) = ready.recv().map_err(|_| "The Windows shortcut could not be registered.")??;
        Ok(Self { label, thread_id, worker: Some(worker) })
    }
    #[cfg(not(windows))]
    fn register(
        _shift: bool,
        _keys: &'static [(u32, &str)],
        _unavailable: &'static str,
        _callback: impl Fn() + Send + 'static,
    ) -> Result<Self, String> {
        Err("Global replay shortcuts require Windows.".into())
    }
    pub fn stop(&mut self) {
        #[cfg(windows)]
        unsafe { windows_sys::Win32::UI::WindowsAndMessaging::PostThreadMessageW(self.thread_id, windows_sys::Win32::UI::WindowsAndMessaging::WM_QUIT, 0, 0); }
        if let Some(worker) = self.worker.take() { let _ = worker.join(); }
    }
}
impl Drop for Shortcut { fn drop(&mut self) { self.stop(); } }
