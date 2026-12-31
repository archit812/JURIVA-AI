#import <Foundation/Foundation.h>
#import <EventKit/EventKit.h>

// One-way sync. Retain only opaque identifiers. Never search other events by
// date or title, and never update an event whose ownership marker has changed.
int juriva_calendar(const char *json) {
  @autoreleasepool {
    NSData *data = [[NSString stringWithUTF8String:json] dataUsingEncoding:NSUTF8StringEncoding];
    NSDictionary *request = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
    NSString *scope = request[@"scope"];
    NSDictionary *desired = request[@"events"];
    EKEventStore *store = [[EKEventStore alloc] init];
    if ([request[@"authorize"] boolValue]) {
      dispatch_semaphore_t ready = dispatch_semaphore_create(0);
      __block BOOL allowed = NO;
      void (^completion)(BOOL,NSError *) = ^(BOOL granted,NSError *error) {
        allowed = granted && !error;
        dispatch_semaphore_signal(ready);
      };
      // macOS 13 needs the legacy permission API.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
      if (@available(macOS 14.0, *)) [store requestFullAccessToEventsWithCompletion:completion];
      else [store requestAccessToEntityType:EKEntityTypeEvent completion:completion];
      if (dispatch_semaphore_wait(ready,dispatch_time(DISPATCH_TIME_NOW,120*NSEC_PER_SEC)) || !allowed) return 0;
    }
    EKAuthorizationStatus status = [EKEventStore authorizationStatusForEntityType:EKEntityTypeEvent];
    if (@available(macOS 14.0, *)) {
      if (status != EKAuthorizationStatusFullAccess) return 0;
    } else if (status != EKAuthorizationStatusAuthorized) return 0;
#pragma clang diagnostic pop
    NSUserDefaults *prefs = NSUserDefaults.standardUserDefaults;
    NSString *key = [@"Juriva.calendar." stringByAppendingString:scope];
    NSDictionary *old = [prefs dictionaryForKey:key] ?: @{};
    NSMutableDictionary *newIDs = [NSMutableDictionary dictionary];
    NSMutableSet *slots = [NSMutableSet setWithArray:old.allKeys];
    [slots addObjectsFromArray:desired.allKeys];
    NSMutableDictionary *pending = [NSMutableDictionary dictionary];
    for (NSString *slot in slots) {
      NSString *marker = [NSString stringWithFormat:@"juriva://calendar/%@/%@",scope,slot];
      EKEvent *event = old[slot] ? [store eventWithIdentifier:old[slot]] : nil;
      if (event && ![event.URL.absoluteString isEqual:marker]) return -1;
      NSDictionary *row = desired[slot];
      if (!row) {
        if (event && ![store removeEvent:event span:EKSpanThisEvent commit:NO error:nil]) return -1;
        continue;
      }
      if (!event) {
        if (!store.defaultCalendarForNewEvents.allowsContentModifications) return -1;
        event = [EKEvent eventWithEventStore:store];
        event.calendar = store.defaultCalendarForNewEvents;
        event.URL = [NSURL URLWithString:marker];
      }
      event.title = row[@"title"];
      event.startDate = [NSDate dateWithTimeIntervalSince1970:[row[@"start"] doubleValue]/1000];
      event.endDate = [event.startDate dateByAddingTimeInterval:1800];
      if (row[@"alarms"]) {
        NSMutableArray *alarms = [NSMutableArray array];
        for (NSNumber *ms in row[@"alarms"]) {
          NSDate *when = [NSDate dateWithTimeIntervalSince1970:ms.doubleValue / 1000];
          [alarms addObject:[EKAlarm alarmWithAbsoluteDate:when]];
        }
        event.alarms = alarms;
      } else {
        event.alarms = @[[EKAlarm alarmWithRelativeOffset:-1800]];
      }
      if (![store saveEvent:event span:EKSpanThisEvent commit:NO error:nil]) return -1;
      pending[slot] = event;
    }
    if (![store commit:nil]) return -1;
    for (NSString *slot in pending) {
      EKEvent *event = pending[slot];
      if (!event.eventIdentifier) return -1;
      newIDs[slot] = event.eventIdentifier;
    }
    [prefs setObject:newIDs forKey:key];
    return 1;
  }
}
