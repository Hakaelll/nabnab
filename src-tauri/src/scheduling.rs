use serde::{Deserialize, Serialize};
use std::cmp::Ordering;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Priority {
    High,
    #[default]
    Normal,
    Low,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum MissedPolicy {
    #[default]
    RunWhenPossible,
    Ask,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Schedule {
    #[default]
    Immediate,
    Once {
        at: u64,
        timezone: String,
        missed: MissedPolicy,
        grace_minutes: u16,
    },
    Window {
        start_minute: u16,
        end_minute: u16,
        weekdays: Vec<u8>,
        timezone: String,
    },
}

impl Schedule {
    pub fn validate(&self) -> Result<(), String> {
        match self {
            Self::Immediate => Ok(()),
            Self::Once {
                at,
                timezone,
                grace_minutes,
                ..
            } => {
                if *at == 0 || *at > 253_402_300_799_000 || *grace_minutes > 10_080 {
                    return Err("Choose a valid date and a grace period up to one week.".into());
                }
                wall_clock(timezone, *at).map(|_| ())
            }
            Self::Window {
                start_minute,
                end_minute,
                weekdays,
                timezone,
            } => {
                if *start_minute >= 1440
                    || *end_minute >= 1440
                    || start_minute == end_minute
                    || weekdays.is_empty()
                    || weekdays.iter().any(|day| *day > 6)
                {
                    return Err(
                        "Choose different start and end times and at least one weekday.".into(),
                    );
                }
                wall_clock(timezone, crate::queue::now()).map(|_| ())
            }
        }
    }

    pub fn needs_review(&self, stamp: u64) -> bool {
        matches!(self, Self::Once { at, missed: MissedPolicy::Ask, grace_minutes, .. }
            if stamp > at.saturating_add(u64::from(*grace_minutes) * 60_000))
    }

    pub fn eligible(&self, stamp: u64) -> bool {
        match self {
            Self::Immediate => true,
            Self::Once { at, .. } => stamp >= *at && !self.needs_review(stamp),
            Self::Window {
                start_minute,
                end_minute,
                weekdays,
                timezone,
            } => wall_clock(timezone, stamp)
                .is_ok_and(|clock| in_window(*start_minute, *end_minute, weekdays, clock)),
        }
    }
}

#[derive(Clone, Copy, Debug)]
struct WallClock {
    minute: u16,
    weekday: u8,
}

fn in_window(start: u16, end: u16, weekdays: &[u8], clock: WallClock) -> bool {
    if start < end {
        weekdays.contains(&clock.weekday) && (start..end).contains(&clock.minute)
    } else if clock.minute >= start {
        weekdays.contains(&clock.weekday)
    } else {
        clock.minute < end && weekdays.contains(&((clock.weekday + 6) % 7))
    }
}

pub fn compare(left: &crate::queue::Job, right: &crate::queue::Job, stamp: u64) -> Ordering {
    let rank = |job: &crate::queue::Job| {
        let base = match job.priority {
            Priority::High => 4,
            Priority::Normal => 2,
            Priority::Low => 0,
        };
        base + stamp.saturating_sub(job.created_at) / (15 * 60_000)
    };
    rank(right)
        .cmp(&rank(left))
        .then_with(|| left.manual_order.cmp(&right.manual_order))
        .then_with(|| left.created_at.cmp(&right.created_at))
        .then_with(|| left.id.cmp(&right.id))
}

fn wall_clock(zone: &str, stamp: u64) -> Result<WallClock, String> {
    if zone == "UTC" {
        return Ok(WallClock {
            minute: ((stamp / 60_000) % 1440) as u16,
            weekday: (((stamp / 86_400_000) + 3) % 7) as u8,
        });
    }
    #[cfg(windows)]
    return windows_time::clock(zone, stamp);
    #[cfg(not(windows))]
    Err("This build supports recurring windows in UTC only.".into())
}

#[tauri::command]
pub fn local_timezone() -> Result<String, String> {
    #[cfg(windows)]
    return windows_time::local_zone();
    #[cfg(not(windows))]
    Ok("UTC".into())
}

#[cfg(windows)]
mod windows_time {
    use super::WallClock;
    use std::{
        collections::HashMap,
        sync::{Mutex, OnceLock},
    };

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    struct SystemTime {
        year: u16,
        month: u16,
        weekday: u16,
        day: u16,
        hour: u16,
        minute: u16,
        second: u16,
        millis: u16,
    }
    #[repr(C)]
    struct FileTime {
        low: u32,
        high: u32,
    }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Zone {
        bias: i32,
        standard_name: [u16; 32],
        standard_date: SystemTime,
        standard_bias: i32,
        daylight_name: [u16; 32],
        daylight_date: SystemTime,
        daylight_bias: i32,
        key: [u16; 128],
        dynamic_disabled: u8,
    }
    impl Default for Zone {
        fn default() -> Self {
            Self {
                bias: 0,
                standard_name: [0; 32],
                standard_date: SystemTime::default(),
                standard_bias: 0,
                daylight_name: [0; 32],
                daylight_date: SystemTime::default(),
                daylight_bias: 0,
                key: [0; 128],
                dynamic_disabled: 0,
            }
        }
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetDynamicTimeZoneInformation(zone: *mut Zone) -> u32;
        fn EnumDynamicTimeZoneInformation(index: u32, zone: *mut Zone) -> u32;
        fn FileTimeToSystemTime(file: *const FileTime, system: *mut SystemTime) -> i32;
        fn SystemTimeToTzSpecificLocalTimeEx(
            zone: *const Zone,
            utc: *const SystemTime,
            local: *mut SystemTime,
        ) -> i32;
    }
    fn key(zone: &Zone) -> String {
        let end = zone
            .key
            .iter()
            .position(|c| *c == 0)
            .unwrap_or(zone.key.len());
        String::from_utf16_lossy(&zone.key[..end])
    }
    pub(super) fn local_zone() -> Result<String, String> {
        let mut zone = Zone::default();
        if unsafe { GetDynamicTimeZoneInformation(&mut zone) } == u32::MAX {
            return Err("Could not read the Windows time zone.".into());
        }
        let name = key(&zone);
        if name.is_empty() {
            return Err("The Windows time zone has no stable identifier. Choose UTC.".into());
        }
        Ok(name)
    }
    fn find(name: &str) -> Result<Zone, String> {
        static CACHE: OnceLock<Mutex<HashMap<String, Zone>>> = OnceLock::new();
        let mut cache = CACHE
            .get_or_init(|| Mutex::new(HashMap::new()))
            .lock()
            .unwrap();
        if let Some(zone) = cache.get(name) {
            return Ok(*zone);
        }
        if name.len() > 128 {
            return Err("Invalid time zone.".into());
        }
        for index in 0..1024 {
            let mut zone = Zone::default();
            if unsafe { EnumDynamicTimeZoneInformation(index, &mut zone) } != 0 {
                break;
            }
            if key(&zone) == name {
                cache.insert(name.into(), zone);
                return Ok(zone);
            }
        }
        Err("Choose a Windows time zone identifier or UTC.".into())
    }
    pub(super) fn clock(name: &str, stamp: u64) -> Result<WallClock, String> {
        let zone = find(name)?;
        let ticks = stamp
            .checked_mul(10_000)
            .and_then(|t| t.checked_add(116_444_736_000_000_000))
            .ok_or("Invalid date.")?;
        let file = FileTime {
            low: ticks as u32,
            high: (ticks >> 32) as u32,
        };
        let mut utc = SystemTime::default();
        let mut local = SystemTime::default();
        if unsafe { FileTimeToSystemTime(&file, &mut utc) } == 0
            || unsafe { SystemTimeToTzSpecificLocalTimeEx(&zone, &utc, &mut local) } == 0
        {
            return Err("Could not apply the saved time zone.".into());
        }
        Ok(WallClock {
            minute: local.hour * 60 + local.minute,
            weekday: ((local.weekday + 6) % 7) as u8,
        })
    }
}
