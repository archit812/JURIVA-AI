// Opt-in public landing page test. No case data, credentials or form submissions.
#import "../src-tauri/src/court.m"
char *juriva_pdf(const char *title, const char *body){return NULL;}
int main(void){
    @autoreleasepool {
        [NSApplication sharedApplication];
        dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0), ^{
            char *result=juriva_lookup(1);
            if(result)exit(2);
            puts("Window closed without returning website content");
            exit(0);
        });
        [NSTimer scheduledTimerWithTimeInterval:0.5 repeats:YES block:^(NSTimer *timer){
            for(NSWindow *window in NSApp.windows){
                if(![window.delegate isKindOfClass:JurivaPortal.class])continue;
                JurivaPortal *portal=(JurivaPortal *)window.delegate;
                if(!portal.trademark || portal.view.configuration.websiteDataStore.persistent)exit(3);
                if(portal.view.loading || !portal.view.title.length)continue;
                [timer invalidate];
                if(![portal.view.URL.host isEqual:@"tmrsearch.ipindia.gov.in"])exit(4);
                NSLog(@"IP India page title %@",portal.view.title);
                if(![portal.view.title.lowercaseString containsString:@"search"])exit(5);
                [portal read:nil];
            }
        }];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW,45*NSEC_PER_SEC),dispatch_get_main_queue(),^{exit(6);});
        [NSApp run];
    }
    return 1;
}
