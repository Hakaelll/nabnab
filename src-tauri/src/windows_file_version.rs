use std::{fs::File, mem::size_of, os::windows::io::AsRawHandle};
use windows_sys::Win32::Storage::FileSystem::{
    FileBasicInfo, FileIdInfo, GetFileInformationByHandleEx, FILE_BASIC_INFO, FILE_ID_INFO,
};

#[derive(PartialEq, Eq)]
pub(crate) struct WindowsFileVersion {
    pub(crate) volume: u64,
    pub(crate) id: [u8; 16],
    pub(crate) changed: i64,
    pub(crate) written: i64,
}

pub(crate) fn read(file: &File) -> Option<WindowsFileVersion> {
    let handle = file.as_raw_handle();
    let mut basic = FILE_BASIC_INFO::default();
    let mut identity = FILE_ID_INFO::default();
    if unsafe {
        GetFileInformationByHandleEx(
            handle,
            FileBasicInfo,
            (&mut basic as *mut FILE_BASIC_INFO).cast(),
            size_of::<FILE_BASIC_INFO>() as u32,
        )
    } == 0
        || unsafe {
            GetFileInformationByHandleEx(
                handle,
                FileIdInfo,
                (&mut identity as *mut FILE_ID_INFO).cast(),
                size_of::<FILE_ID_INFO>() as u32,
            )
        } == 0
        || identity.FileId.Identifier == [0; 16]
        || basic.ChangeTime <= 0
        || basic.LastWriteTime <= 0
    {
        return None;
    }
    Some(WindowsFileVersion {
        volume: identity.VolumeSerialNumber,
        id: identity.FileId.Identifier,
        changed: basic.ChangeTime,
        written: basic.LastWriteTime,
    })
}
