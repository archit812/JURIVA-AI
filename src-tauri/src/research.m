#import <AppKit/AppKit.h>
#import <WebKit/WebKit.h>
#import <NaturalLanguage/NaturalLanguage.h>

// Public documents and the query stay on this device. No remote fallback.
char *juriva_distances(const char *input) {
    @autoreleasepool {
        NSArray *items=[NSJSONSerialization JSONObjectWithData:[NSData dataWithBytes:input length:strlen(input)] options:0 error:nil];
        NLEmbedding *model=[NLEmbedding sentenceEmbeddingForLanguage:NLLanguageEnglish];
        if(!model || !items.count)return NULL;
        NSMutableArray *scores=[NSMutableArray array];
        @synchronized(model){
            for(NSUInteger i=1;i<items.count;i++){
                double distance=[model distanceBetweenString:items[0] andString:items[i] distanceType:NLDistanceTypeCosine];
                [scores addObject:@(isfinite(distance)?distance:2)];
            }
        }
        NSData *data=[NSJSONSerialization dataWithJSONObject:scores options:0 error:nil];
        return data?strdup([[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding].UTF8String):NULL;
    }
}

// Separate window, ephemeral storage, no application scripts, file access or IPC bridge.
@interface ResearchWindow : NSObject <WKNavigationDelegate, NSWindowDelegate>
@property(nonatomic,strong) WKWebView *view;
@property(nonatomic,strong) NSTextField *origin;
@property(nonatomic,copy) NSString *captured;
@property(nonatomic,strong) dispatch_semaphore_t done;
@end
@implementation ResearchWindow
- (void)windowWillClose:(NSNotification *)n {
    [self.view stopLoading];
    dispatch_semaphore_signal(self.done);
}
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)nav decisionHandler:(void (^)(WKNavigationActionPolicy))decide {
    NSURL *url=nav.request.URL;
    if(![url.scheme isEqual:@"https"]||!url.host.length||url.user||url.password||nav.shouldPerformDownload){
        decide(WKNavigationActionPolicyCancel);
        return;
    }
    if(!nav.targetFrame){
        decide(WKNavigationActionPolicyCancel);
        [web loadRequest:nav.request];
        return;
    }
    decide(WKNavigationActionPolicyAllow);
}
- (void)webView:(WKWebView *)v didCommitNavigation:(WKNavigation *)n {
    self.origin.stringValue=v.URL.host?:@"";
    v.window.title=[@"Juriva   /   " stringByAppendingString:self.origin.stringValue];
}
- (void)webView:(WKWebView *)v didFailProvisionalNavigation:(WKNavigation *)n withError:(NSError *)err {
    if(err.code!=NSURLErrorCancelled)self.origin.stringValue=@"Page unavailable. Go back or retry.";
}
#ifdef JURIVA_SMOKE
// Exercise the real, unprivileged window using public text only in a smoke build.
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)nav {
    if(![web.URL.host isEqual:@"lawcommissionofindia.nic.in"])return;
    [web evaluateJavaScript:@"if(!window.__TAURI__ && !window.__TAURI_INTERNALS__) {const s=getSelection();s.selectAllChildren(document.body);}"
          completionHandler:^(id value, NSError *error){
        (void)value;
        if(!error)[self capture:nil];
    }];
}
#endif
- (void)capture:(id)sender {
    NSURL *url=self.view.URL;
    if(self.captured||self.view.loading||![url.scheme isEqual:@"https"]||!url.host.length)return;
    NSString *title=self.view.title?:url.host;
    __weak ResearchWindow *weakSelf=self;
    [self.view evaluateJavaScript:@"String(window.getSelection()).slice(0,12000)" inFrame:nil inContentWorld:WKContentWorld.defaultClientWorld completionHandler:^(id selection,NSError *error){
        ResearchWindow *portal=weakSelf;
        if(!portal.view.window.visible||![portal.view.URL isEqual:url])return;
        NSString *quote=!error&&[selection isKindOfClass:NSString.class]?selection:@"";
        NSData *data=[NSJSONSerialization dataWithJSONObject:@{@"title":title,@"url":url.absoluteString,@"text":quote} options:0 error:nil];
        portal.captured=[[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
        [portal.view.window close];
    }];
}
@end

char *juriva_research_web(const char *start){
    __block ResearchWindow *session;
    __block NSWindow *window;
    __block __weak NSWindow *workspace;
    __block NSRect originalFrame,readerFrame;
    __block BOOL tiled=NO;
    dispatch_semaphore_t done=dispatch_semaphore_create(0);
    dispatch_sync(dispatch_get_main_queue(), ^{
        session=[ResearchWindow new];
        session.done=done;
        window=[[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,900,680)
          styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskResizable
          backing:NSBackingStoreBuffered defer:NO];
        window.releasedWhenClosed=NO;
        window.delegate=session;
        window.minSize=NSMakeSize(620,400);
        WKWebViewConfiguration *config=[WKWebViewConfiguration new];
        config.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
        WKWebView *v=[[WKWebView alloc] initWithFrame:NSMakeRect(0,48,900,632) configuration:config];
        session.view=v;
        v.navigationDelegate=session;
        v.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
        [window.contentView addSubview:v];
        session.origin=[NSTextField labelWithString:@"Select text on a page, then review the reference."];
        session.origin.frame=NSMakeRect(182,14,520,20);
        session.origin.autoresizingMask=NSViewWidthSizable;
        [window.contentView addSubview:session.origin];
        NSButton *back=[NSButton buttonWithTitle:@"Back" target:v action:@selector(goBack)];
        NSButton *reload=[NSButton buttonWithTitle:@"Reload" target:v action:@selector(reload)];
        NSButton *review=[NSButton buttonWithTitle:@"Review reference" target:session action:@selector(capture:)];
        back.frame=NSMakeRect(10,8,75,32);
        reload.frame=NSMakeRect(85,8,85,32);
        review.frame=NSMakeRect(716,8,170,32);
        review.autoresizingMask=NSViewMinXMargin;
        for(NSButton *b in @[back,reload,review])[window.contentView addSubview:b];
        // Place the isolated browser beside the case material on wider displays.
        workspace=NSApp.mainWindow;
        NSRect visible=(workspace.screen?:NSScreen.mainScreen).visibleFrame;
        if(visible.size.width>=1250 && workspace && !(workspace.styleMask&NSWindowStyleMaskFullScreen)){
            CGFloat width=MIN(820,floor(visible.size.width*.48));
            originalFrame=workspace.frame;
            [workspace setFrame:NSMakeRect(NSMinX(visible),NSMinY(visible),visible.size.width-width,visible.size.height) display:YES];
            readerFrame=workspace.frame;
            tiled=YES;
            [window setFrame:NSMakeRect(NSMaxX(visible)-width,NSMinY(visible),width,visible.size.height) display:NO];
        }else [window center];
        [window makeKeyAndOrderFront:nil];
        [v loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@(start)]]];
    });
    dispatch_semaphore_wait(done,dispatch_time(DISPATCH_TIME_NOW,(long long)600*NSEC_PER_SEC));
    __block char *answer=NULL;
    dispatch_sync(dispatch_get_main_queue(), ^{
        if(tiled && workspace && NSEqualRects(workspace.frame,readerFrame))
            [workspace setFrame:originalFrame display:YES];
        window.delegate=nil;
        if(window.visible)[window close];
        if(session.captured)answer=strdup(session.captured.UTF8String);
        window=nil;
        session=nil;
    });
    return answer;
}
