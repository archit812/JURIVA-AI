#import <AppKit/AppKit.h>
#import <PDFKit/PDFKit.h>
#import <Vision/Vision.h>
#import <WebKit/WebKit.h>
#import <ImageIO/ImageIO.h>

extern char *juriva_pdf(const char *, const char *);
static PDFDocument *textPDF(NSString *title, NSString *text) {
    char *raw = juriva_pdf(title.UTF8String,text.UTF8String);
    if (!raw) return nil;
    NSData *bytes = [[NSData alloc] initWithBase64EncodedString:@(raw) options:0];
    free(raw);
    return [[PDFDocument alloc] initWithData:bytes];
}
static NSImage *photo(NSData *data) {
    CGImageSourceRef source=CGImageSourceCreateWithData((__bridge CFDataRef)data,NULL);
    if (!source) return nil;
    NSDictionary *options=@{(id)kCGImageSourceCreateThumbnailFromImageAlways:@YES,
        (id)kCGImageSourceCreateThumbnailWithTransform:@YES,(id)kCGImageSourceThumbnailMaxPixelSize:@3500};
    CGImageRef ref=CGImageSourceCreateThumbnailAtIndex(source,0,(__bridge CFDictionaryRef)options);
    CFRelease(source);
    if (!ref) return nil;
    NSImage *image=[[NSImage alloc] initWithCGImage:ref size:NSZeroSize];
    CGImageRelease(ref);
    return image;
}
// Normalised line rectangles use a top-left origin in the reader.
static NSArray *region(NSRange range, CGRect rect) {
    return @[@(range.location),@(range.length),@(rect.origin.x),@(1-CGRectGetMaxY(rect)),@(rect.size.width),@(rect.size.height)];
}
static NSDictionary *recognize(NSImage *image) {
    CGImageRef cg=[image CGImageForProposedRect:NULL context:nil hints:nil];
    if (!cg) return nil;
    VNRecognizeTextRequest *request=[VNRecognizeTextRequest new];
    request.recognitionLevel=VNRequestTextRecognitionLevelAccurate;
    request.automaticallyDetectsLanguage=YES;
    VNImageRequestHandler *handler=[[VNImageRequestHandler alloc] initWithCGImage:cg options:@{}];
    if (![handler performRequests:@[request] error:NULL]) return nil;
    NSMutableString *text=[NSMutableString new];
    NSMutableArray *regions=[NSMutableArray new];
    double sum=0;
    NSUInteger count=0, uncertain=0;
    for(VNRecognizedTextObservation *result in request.results){
        VNRecognizedText *candidate=[result topCandidates:1].firstObject;
        if(!candidate.string.length) continue;
        if(text.length) [text appendString:@"\n"];
        if(regions.count<2000)
            [regions addObject:[region(NSMakeRange(text.length,candidate.string.length),result.boundingBox)
                                arrayByAddingObject:@(lround(candidate.confidence*100))]];
        [text appendString:candidate.string];
        sum+=candidate.confidence;
        if(lround(candidate.confidence*100)<90) uncertain++;
        count++;
    }
    return @{@"text":text,@"regions":regions,@"engine":@"Apple Vision",
             @"confidence":@(count?lround(sum*100/count):0),@"uncertain":@(uncertain)};
}
static NSDictionary *digital(PDFPage *page,NSString *text) {
    NSMutableArray *regions=[NSMutableArray new];
    NSRect crop=[page boundsForBox:kPDFDisplayBoxCropBox];
    if(page.rotation==0 && crop.size.width>0 && crop.size.height>0){
        [text enumerateSubstringsInRange:NSMakeRange(0,text.length) options:NSStringEnumerationByLines
            usingBlock:^(NSString *line,NSRange range,NSRange full,BOOL *stop){
                (void)line; (void)full;
                if(regions.count>=500){*stop=YES;return;}
                if(!range.length || NSMaxRange(range)>page.numberOfCharacters)return;
                NSRect rect=[[page selectionForRange:range] boundsForPage:page];
                if(NSIsEmptyRect(rect))return;
                rect.origin.x=(rect.origin.x-crop.origin.x)/crop.size.width;
                rect.origin.y=(rect.origin.y-crop.origin.y)/crop.size.height;
                rect.size.width/=crop.size.width;
                rect.size.height/=crop.size.height;
                [regions addObject:region(range,rect)];
            }];
    }
    return @{@"text":text,@"regions":regions};
}
static NSString *plain(NSData *data,NSString *ext) {
    if ([ext isEqual:@"txt"]) return [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    if ([ext isEqual:@"docx"]) {
        NSAttributedString *copy=[[NSAttributedString alloc] initWithData:data
            options:@{NSDocumentTypeDocumentOption:NSOfficeOpenXMLTextDocumentType}
            documentAttributes:NULL error:NULL];
        if(!copy.length)return copy.string;
        // Retain cell boundaries when converting a Word table to searchable text.
        NSMutableString *result=[NSMutableString new];
        __block NSTextTableBlock *last=nil;
        [copy.string enumerateSubstringsInRange:NSMakeRange(0,copy.length) options:NSStringEnumerationByParagraphs
            usingBlock:^(NSString *line,NSRange range,NSRange full,BOOL *stop){
                (void)full; (void)stop;
                NSParagraphStyle *style=[copy attribute:NSParagraphStyleAttributeName atIndex:range.location effectiveRange:NULL];
                id block=style.textBlocks.lastObject;
                NSTextTableBlock *cell=[block isKindOfClass:NSTextTableBlock.class]?block:nil;
                if(result.length) [result appendString:cell && cell.table==last.table && cell.startingRow==last.startingRow ? @"\t":@"\n"];
                [result appendString:line];
                last=cell;
            }];
        return result;
    }
    return nil;
}
char *juriva_pages(const unsigned char *bytes,size_t size,const char *format) {
    @autoreleasepool {
        NSData *data=[NSData dataWithBytes:bytes length:size];
        NSString *ext=@(format);
        NSMutableArray *pages=[NSMutableArray new];
        if ([ext isEqual:@"pdf"]) {
            PDFDocument *pdf=[[PDFDocument alloc] initWithData:data];
            if(!pdf.pageCount||pdf.pageCount>250||pdf.isLocked||!pdf.allowsCopying) return NULL;
            NSUInteger total=0;
            for(NSUInteger i=0;i<pdf.pageCount;i++) @autoreleasepool {
                PDFPage *page=[pdf pageAtIndex:i];
                NSString *text=page.string;
                NSDictionary *row=[text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet].length
                    ? digital(page,text) : recognize([page thumbnailOfSize:NSMakeSize(2000,2000) forBox:kPDFDisplayBoxCropBox]);
                total+=[row[@"text"] length];
                if(total>1500000)return NULL;
                [pages addObject:row?:@{@"text":@"",@"unreadable":@YES}];
            }
        } else {
            NSString *text=plain(data,ext);
            NSDictionary *row=text?@{@"text":text}:([ext isEqual:@"docx"]?nil:recognize(photo(data)));
            if(!row||[row[@"text"] length]>1500000)return NULL;
            [pages addObject:row];
        }
        NSData *json=[NSJSONSerialization dataWithJSONObject:pages options:0 error:NULL];
        return json?strdup([[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding].UTF8String):NULL;
    }
}

static PDFDocument *part(NSDictionary *item) {
    NSData *data=[[NSData alloc] initWithBase64EncodedString:item[@"body"] options:0];
    NSString *ext=[item[@"name"] pathExtension].lowercaseString;
    if([ext isEqual:@"pdf"])return [[PDFDocument alloc] initWithData:data];
    if([ext isEqual:@"txt"]||[ext isEqual:@"docx"]){
        NSString *text=plain(data,ext);
        return text.length?textPDF(item[@"name"],text):nil;
    }
    NSImage *image=photo(data);
    if(!image)return nil;
    PDFPage *page=[[PDFPage alloc] initWithImage:image];
    if(!page)return nil;
    PDFDocument *doc=[PDFDocument new];
    [doc insertPage:page atIndex:0];
    return doc;
}
// Preserve the original pages of PDFs, including signatures as visible marks only.
// The derivative is never presented as a signed original.
char *juriva_merge(const char *input) {
    @autoreleasepool {
        NSArray *parts=[NSJSONSerialization JSONObjectWithData:[@(input) dataUsingEncoding:NSUTF8StringEncoding] options:0 error:NULL];
        NSMutableArray *docs=[NSMutableArray new], *starts=[NSMutableArray new];
        NSMutableString *index=[NSMutableString new];
        NSUInteger count=0;
        for(NSDictionary *item in parts) {
            PDFDocument *doc=part(item);
            if(!doc.pageCount||doc.isLocked||!doc.allowsCopying||!doc.allowsPrinting||doc.pageCount>250||count+doc.pageCount>700)return NULL;
            NSUInteger page=[item[@"page"] unsignedIntegerValue]?:1;
            if (page>doc.pageCount)return NULL;
            [starts addObject:@(count+page-1)];
            [docs addObject:doc];
            count+=doc.pageCount;
        }
        PDFDocument *result=nil;
        NSUInteger offset=1;
        for(int pass=0;pass<6;pass++){
            [index setString:@"Hearing file   /   Index\n\n"];
            for(NSUInteger i=0;i<parts.count;i++)
                [index appendFormat:@"p. %lu     %@\n\n",(unsigned long)(offset+[starts[i] unsignedIntegerValue]+1),parts[i][@"label"]];
            result=textPDF(parts[0][@"title"],index);
            if (!result)return NULL;
            if(result.pageCount==offset)break;
            if(pass==5)return NULL;
            offset=result.pageCount;
        }
        PDFOutline *root=[PDFOutline new];
        for(NSUInteger i=0;i<docs.count;i++){
            PDFDocument *doc=docs[i];
            for(NSUInteger j=0;j<doc.pageCount;j++) {
                PDFPage *copy=[[doc pageAtIndex:j] copy];
                if(!copy)return NULL;
                [result insertPage:copy atIndex:result.pageCount];
            }
            PDFPage *page=[result pageAtIndex:offset+[starts[i] unsignedIntegerValue]];
            NSRect box=[page boundsForBox:kPDFDisplayBoxCropBox];
            PDFOutline *entry=[PDFOutline new];
            entry.label=parts[i][@"label"];
            entry.destination=[[PDFDestination alloc] initWithPage:page atPoint:NSMakePoint(NSMinX(box),NSMaxY(box))];
            [root insertChild:entry atIndex:i];
        }
        result.outlineRoot=root;
        NSData *output=result.dataRepresentation;
        return output?strdup([output base64EncodedStringWithOptions:0].UTF8String):NULL;
    }
}

// A separate ephemeral browser has no Tauri bridge or access to Juriva's local files.
@interface JurivaPortal : NSObject <WKNavigationDelegate, NSWindowDelegate>
@property(nonatomic,strong) WKWebView *view;
@property(nonatomic,copy) NSURL *home;
@property(nonatomic) BOOL trademark;
@property(nonatomic,strong) NSTextField *status;
@property(nonatomic,copy) NSString *result;
@property(nonatomic,strong) dispatch_semaphore_t done;
@end
@implementation JurivaPortal
- (void)webView:(WKWebView *)v decidePolicyForNavigationAction:(WKNavigationAction *)nav decisionHandler:(void (^)(WKNavigationActionPolicy))decide {
    NSURL *url=nav.request.URL;
    BOOL ok=[url.scheme isEqual:@"https"]&&[url.host.lowercaseString isEqual:self.home.host] && (!url.port || url.port.integerValue==443);
    decide(ok?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
}
- (void)windowWillClose:(NSNotification *)notification { [self.view stopLoading];dispatch_semaphore_signal(self.done); }
- (void)webView:(WKWebView *)view didFailProvisionalNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    if(error.code!=NSURLErrorCancelled)self.status.stringValue=[@"Retry or close to enter details manually. " stringByAppendingString:error.localizedDescription];
}
- (void)retry:(id)sender {
    self.status.stringValue=self.trademark ? @"Verify on IP India. Copy only public results, then close to record them in Juriva." : @"Complete the official search and CAPTCHA, then choose Review result.";
    [self.view loadRequest:[NSURLRequest requestWithURL:self.home]];
}
- (void)read:(id)sender {
    if(self.trademark){ [self.view.window close]; return; }
    if(![self.view.URL.host.lowercaseString isEqual:@"services.ecourts.gov.in"])return;
    __weak JurivaPortal *weakSelf=self;
    // Send one extra character so the parser can reject a truncated result.
    [self.view evaluateJavaScript:@"document.body.innerText.slice(0,150001)" completionHandler:^(id result,NSError *error) {
        JurivaPortal *p=weakSelf;
        if(!p||!p.view.window.visible)return;
        if(!error&&[result isKindOfClass:NSString.class]&&[result length]){
            p.result=result;
            [p.view.window close];
        }else p.status.stringValue=@"Result unavailable. Retry, or close to enter details manually.";
    }];
}
@end
char *juriva_lookup(int trademark){
    __block char *answer=NULL;
    dispatch_semaphore_t done=dispatch_semaphore_create(0);
    __block JurivaPortal *portal;
    __block NSWindow *window;
    dispatch_sync(dispatch_get_main_queue(), ^{
        portal=[JurivaPortal new];
        portal.done=done;
        portal.trademark=trademark!=0;
        portal.home=[NSURL URLWithString:trademark ? @"https://tmrsearch.ipindia.gov.in/tmrpublicsearch/" : @"https://services.ecourts.gov.in/ecourtindia_v6/"];
        window=[[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,960,680)
            styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskResizable
            backing:NSBackingStoreBuffered defer:NO];
        window.releasedWhenClosed=NO;
        window.title=[@"Juriva   /   " stringByAppendingString:portal.home.host];
        window.minSize=NSMakeSize(750,500);
        window.delegate=portal;
        WKWebViewConfiguration *config=[WKWebViewConfiguration new];
        config.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
        portal.view=[[WKWebView alloc] initWithFrame:NSMakeRect(0,48,960,632) configuration:config];
        portal.view.navigationDelegate=portal;
        portal.view.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
        [window.contentView addSubview:portal.view];
        portal.status=[NSTextField labelWithString:@""];
        portal.status.frame=NSMakeRect(18,14,675,19);
        portal.status.autoresizingMask=NSViewWidthSizable;
        [window.contentView addSubview:portal.status];
        NSButton *retry=[NSButton buttonWithTitle:@"Retry" target:portal action:@selector(retry:)];
        NSButton *use=[NSButton buttonWithTitle:(trademark ? @"Done" : @"Review result") target:portal action:@selector(read:)];
        retry.frame=NSMakeRect(704,8,90,32);
        use.frame=NSMakeRect(800,8,145,32);
        for(NSButton *b in @[retry,use]){
            b.autoresizingMask=NSViewMinXMargin;
            [window.contentView addSubview:b];
        }
        [window center];
        [window makeKeyAndOrderFront:nil];
        [portal retry:nil];
    });
    dispatch_semaphore_wait(done,dispatch_time(DISPATCH_TIME_NOW,10*60*NSEC_PER_SEC));
    dispatch_sync(dispatch_get_main_queue(), ^{
        window.delegate=nil;
        if(window.visible)[window close];
        if(portal.result)answer=strdup(portal.result.UTF8String);
        portal=nil;
        window=nil;
    });
    return answer;
}
int juriva_mail(const char *recipient,const char *subject,const char *body){
    __block BOOL opened=NO;
    dispatch_sync(dispatch_get_main_queue(), ^{
        NSSharingService *service=[NSSharingService sharingServiceNamed:NSSharingServiceNameComposeEmail];
        service.recipients=@[@(recipient)];
        service.subject=@(subject);
        if([service canPerformWithItems:@[@(body)]]){
            [service performWithItems:@[@(body)]];
            opened=YES;
        }
    });
    return opened;
}

// This view receives only the service or paste operation selected by the user.
@interface JurivaScanner : NSView <NSServicesMenuRequestor,NSWindowDelegate>
@property(nonatomic,strong) NSData *data;
@property(nonatomic,copy) NSString *format;
@property(nonatomic,strong) dispatch_semaphore_t done;
@end
@implementation JurivaScanner
- (BOOL)acceptsFirstResponder {return YES;}
- (void)windowWillClose:(NSNotification *)notification { dispatch_semaphore_signal(self.done); }
- (id)validRequestorForSendType:(NSPasteboardType)send returnType:(NSPasteboardType)type {
    if(!send&&[@[NSPasteboardTypePDF,NSPasteboardTypeTIFF,NSPasteboardTypePNG,@"public.jpeg"] containsObject:type])return self;
    return [super validRequestorForSendType:send returnType:type];
}
- (BOOL)readSelectionFromPasteboard:(NSPasteboard *)board {
    NSData *pdf=[board dataForType:NSPasteboardTypePDF];
    if(pdf.length){
        self.data=pdf;
        self.format=@"pdf";
    }else{
        NSImage *image=[[NSImage alloc] initWithPasteboard:board];
        if(!image)return NO;
        NSBitmapImageRep *bitmap=[NSBitmapImageRep imageRepWithData:image.TIFFRepresentation];
        self.data=[bitmap representationUsingType:NSBitmapImageFileTypePNG properties:[NSDictionary dictionary]];
        self.format=@"png";
    }
    if(!self.data.length)return NO;
    [self.window close];
    return YES;
}
- (void)paste:(id)sender {
    if(![self readSelectionFromPasteboard:NSPasteboard.generalPasteboard])NSBeep();
}
- (void)drawRect:(NSRect)dirtyRect {
    [@"Control-click here and choose Scan Documents from your iPhone or iPad.\nIf unavailable, paste a copied PDF or image, or close and choose a file."
      drawInRect:NSInsetRect(self.bounds,24,46) withAttributes:[NSDictionary dictionaryWithObjectsAndKeys:
        [NSFont systemFontOfSize:14],NSFontAttributeName,NSColor.labelColor,NSForegroundColorAttributeName,nil]];
}
@end
char *juriva_scan(void) {
    __block char *answer=NULL;
    __block NSWindow *window;
    dispatch_semaphore_t done=dispatch_semaphore_create(0);
    dispatch_sync(dispatch_get_main_queue(), ^{
        window=[[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,555,155)
             styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable backing:NSBackingStoreBuffered defer:NO];
        window.releasedWhenClosed=NO;
        window.title=@"Import a scan";
        JurivaScanner *scanner=[[JurivaScanner alloc] initWithFrame:window.contentView.bounds];
        NSMenu *menu=[NSMenu new];
        [menu addItemWithTitle:@"Paste scan" action:@selector(paste:) keyEquivalent:@"v"];
        scanner.menu=menu;
        scanner.done=done;
        window.delegate=scanner;
        window.contentView=scanner;
        [window makeFirstResponder:scanner];
        [window center];
        [window makeKeyAndOrderFront:nil];
    });
    dispatch_semaphore_wait(done,dispatch_time(DISPATCH_TIME_NOW,10*60*NSEC_PER_SEC));
    dispatch_sync(dispatch_get_main_queue(), ^{
        JurivaScanner *scanner=(JurivaScanner *)window.contentView;
        window.delegate=nil;
        if(window.visible)[window close];
        if(scanner.data.length>25*1024*1024)answer=strdup("large");
        else if(scanner.data.length)answer=strdup([[scanner.format stringByAppendingString:[scanner.data base64EncodedStringWithOptions:0]] UTF8String]);
        window=nil;
    });
    return answer;
}

char *juriva_page_image(const unsigned char *bytes,size_t size,size_t index) {
    @autoreleasepool {
        PDFDocument *doc=[[PDFDocument alloc] initWithData:[NSData dataWithBytes:bytes length:size]];
        if(!doc||doc.isLocked||!doc.allowsCopying||index>=doc.pageCount)return NULL;
        NSImage *image=[[doc pageAtIndex:index] thumbnailOfSize:NSMakeSize(1600,1600) forBox:kPDFDisplayBoxCropBox];
        NSBitmapImageRep *bitmap=[NSBitmapImageRep imageRepWithData:image.TIFFRepresentation];
        NSData *png=[bitmap representationUsingType:NSBitmapImageFileTypePNG properties:[NSDictionary dictionary]];
        return png?strdup([png base64EncodedStringWithOptions:0].UTF8String):NULL;
    }
}

int juriva_whatsapp(const char *value) {
    @autoreleasepool {
        NSURL *url = [NSURL URLWithString:[NSString stringWithUTF8String:value]];
        return [url.scheme isEqual:@"whatsapp"] && [NSWorkspace.sharedWorkspace openURL:url];
    }
}
