#import <AppKit/AppKit.h>
#import <CoreText/CoreText.h>
#import <PDFKit/PDFKit.h>

// C callers own the returned UTF-8 string. Each operation accepts data, never a filesystem path.
static NSAttributedString *styled(NSString *s, NSFont *font, NSColor *color, CGFloat spacing) {
    NSMutableParagraphStyle *paragraph = [NSMutableParagraphStyle new];
    paragraph.lineSpacing = spacing;
    paragraph.lineBreakMode = NSLineBreakByWordWrapping;
    return [[NSAttributedString alloc] initWithString:s attributes:@{
        NSFontAttributeName:font, NSForegroundColorAttributeName:color,
        NSParagraphStyleAttributeName:paragraph
    }];
}

static void label(CGContextRef ctx, NSString *text, NSFont *font, NSColor *ink, CGFloat x, CGFloat y) {
    CTLineRef line = CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)styled(text,font,ink,0));
    CGContextSetTextPosition(ctx,x,y);
    CTLineDraw(line,ctx);
    CFRelease(line);
}

char *juriva_pdf(const char *name, const char *body) {
    @autoreleasepool {
        NSString *title = [NSString stringWithUTF8String:name];
        NSString *text = [NSString stringWithUTF8String:body];
        NSColor *ink = [NSColor colorWithSRGBRed:.10 green:.14 blue:.20 alpha:1];
        NSColor *blue = [NSColor colorWithSRGBRed:.18 green:.32 blue:.51 alpha:1];
        NSFont *caption = [NSFont systemFontOfSize:10 weight:NSFontWeightMedium];
        NSMutableAttributedString *copy = [NSMutableAttributedString new];
        [copy appendAttributedString:styled([title stringByAppendingString:@"\n\n"],
              [NSFont fontWithName:@"Georgia-Bold" size:20] ?: [NSFont boldSystemFontOfSize:20],ink,2)];
        [copy appendAttributedString:styled(text,[NSFont fontWithName:@"Georgia" size:12] ?: [NSFont systemFontOfSize:12],ink,4)];
        NSMutableData *bytes = [NSMutableData data];
        CGDataConsumerRef consumer = CGDataConsumerCreateWithCFData((__bridge CFMutableDataRef)bytes);
        CGRect size = CGRectMake(0,0,595.28,841.89);
        CGContextRef ctx = CGPDFContextCreate(consumer,&size,NULL);
        CGDataConsumerRelease(consumer);
        if (!ctx) return NULL;
        CTFramesetterRef setter = CTFramesetterCreateWithAttributedString((__bridge CFAttributedStringRef)copy);
        CGPathRef area = CGPathCreateWithRect(CGRectMake(54,68,487,688),NULL);
        CFIndex offset=0;
        unsigned page=0;
        while (offset < (CFIndex)copy.length && page<300) {
            CGPDFContextBeginPage(ctx,NULL);
            CGContextSetTextMatrix(ctx,CGAffineTransformIdentity);
            label(ctx,[title isEqual:@"Payment receipt"]?@"JURIVA     /     BILLING":@"JURIVA     /     WORKING DRAFT",caption,blue,54,792);
            label(ctx,@"For lawyer review",caption,blue,54,38);
            label(ctx,[NSString stringWithFormat:@"Page %u",++page],caption,blue,490,38);
            CGContextSetRGBFillColor(ctx,.78,.82,.87,1);
            CGContextFillRect(ctx,CGRectMake(54,779,487,1));
            CGContextFillRect(ctx,CGRectMake(54,58,487,1));
            CTFrameRef frame = CTFramesetterCreateFrame(setter,CFRangeMake(offset,0),area,NULL);
            CFIndex length=CTFrameGetVisibleStringRange(frame).length;
            CTFrameDraw(frame,ctx);
            CFRelease(frame);
            CGPDFContextEndPage(ctx);
            if (!length) break;
            offset+=length;
        }
        CFRelease(setter);
        CGPathRelease(area);
        CGPDFContextClose(ctx);
        CGContextRelease(ctx);
        if (offset != (CFIndex)copy.length) return NULL;
        return strdup([bytes base64EncodedStringWithOptions:0].UTF8String);
    }
}

char *juriva_read(const unsigned char *bytes, size_t length, size_t maxPages) {
    @autoreleasepool {
        PDFDocument *doc = [[PDFDocument alloc] initWithData:[NSData dataWithBytes:bytes length:length]];
        if (!doc || doc.isLocked || !doc.allowsCopying || !doc.pageCount || doc.pageCount>maxPages) return NULL;
        NSMutableArray *pages = [NSMutableArray array];
        NSUInteger total=0;
        for (NSUInteger i=0;i<doc.pageCount;i++) {
            NSString *text = [doc pageAtIndex:i].string ?: @"";
            total+=text.length;
            if (total>1500000) return NULL;
            [pages addObject:text];
        }
        NSData *data=[NSJSONSerialization dataWithJSONObject:pages options:0 error:nil];
        return data ? strdup([[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding].UTF8String) : NULL;
    }
}

#import <LocalAuthentication/LocalAuthentication.h>

int juriva_confirm_owner(void) {
    @autoreleasepool {
        LAContext *auth = [[LAContext alloc] init];
        if (![auth canEvaluatePolicy:LAPolicyDeviceOwnerAuthentication error:nil]) return 0;
        dispatch_semaphore_t done = dispatch_semaphore_create(0);
        __block BOOL approved = NO;
        [auth evaluatePolicy:LAPolicyDeviceOwnerAuthentication
             localizedReason:@"Import this Mac’s earlier Juriva cases into the signed-in local account."
                       reply:^(BOOL success, NSError *error) {
            (void)error; approved = success;
            dispatch_semaphore_signal(done);
        }];
        if (dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, 90 * NSEC_PER_SEC))) {
            [auth invalidate];
            return 0;
        }
        return approved ? 1 : 0;
    }
}
