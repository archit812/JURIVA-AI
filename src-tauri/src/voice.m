#import <AVFoundation/AVFoundation.h>
#import <Speech/Speech.h>

// All capture state is confined to the main queue. The audio tap only forwards
// buffers to Speech. Audio never crosses the webview bridge or touches disk.
@interface JurivaCapture : NSObject
@property(nonatomic,copy) NSString *identifier, *phase, *transcript, *message;
@property(nonatomic,strong) SFSpeechRecognizer *recognizer;
@property(nonatomic,strong) SFSpeechAudioBufferRecognitionRequest *request;
@property(nonatomic,strong) SFSpeechRecognitionTask *task;
@property(nonatomic,strong) AVAudioEngine *engine;
@property(nonatomic,strong) NSTimer *watchdog;
@property(nonatomic) BOOL tapped;
@property(nonatomic) NSTimeInterval heartbeat, started, finishing;
@end

static JurivaCapture *current;
static NSTimeInterval nowSeconds(void) { return NSProcessInfo.processInfo.systemUptime; }

@implementation JurivaCapture
- (void)stopAudio {
    if (_tapped) {
        [_engine.inputNode removeTapOnBus:0];
        _tapped = NO;
    }
    [_engine stop];
    _engine = nil;
}
- (void)complete:(NSString *)error {
    [self stopAudio];
    _message = error;
    _phase = error ? @"error" : @"done";
    [_task cancel];
    _task = nil;
    _request = nil;
    _recognizer = nil;
}
- (void)discard {
    [_watchdog invalidate];
    _watchdog = nil;
    [self complete:nil];
    _transcript = nil;
    if (current == self) current = nil;
}
- (void)finish {
    if (![_phase isEqual:@"listening"]) return;
    [self stopAudio];
    _phase = @"finishing";
    _finishing = nowSeconds();
    [_request endAudio];
}
- (void)listen {
    if (current != self || ![_phase isEqual:@"permission"]) return;
    if (!_recognizer.supportsOnDeviceRecognition || !_recognizer.available) {
        [self complete:@"On-device speech is unavailable for this language. Try another language or type instead."];
        return;
    }
    AVAudioEngine *engine = [AVAudioEngine new];
    AVAudioInputNode *input = engine.inputNode;
    AVAudioFormat *format = [input outputFormatForBus:0];
    if (!format.channelCount || !format.sampleRate) {
        [self complete:@"No microphone is available. Check your Mac sound input."];
        return;
    }
    SFSpeechAudioBufferRecognitionRequest *request = [SFSpeechAudioBufferRecognitionRequest new];
    request.requiresOnDeviceRecognition = YES;
    request.shouldReportPartialResults = YES;
    _request = request;
    _engine = engine;
    _phase = @"listening";
    _started = nowSeconds();
    __weak JurivaCapture *weak = self;
    _task = [_recognizer recognitionTaskWithRequest:request resultHandler:^(SFSpeechRecognitionResult *result, NSError *error) {
        dispatch_async(dispatch_get_main_queue(), ^{
            JurivaCapture *capture = weak;
            if (!capture || capture != current || !capture.task) return;
            if (result.bestTranscription.formattedString.length) capture.transcript = result.bestTranscription.formattedString;
            if (result.final || error) {
                [capture complete:error ? @"Recognition ended early. Check any partial text or try again." : nil];
            }
        });
    }];
    @try {
        [input installTapOnBus:0 bufferSize:1024 format:format block:^(AVAudioPCMBuffer *buffer, AVAudioTime *time) {
            (void)time;
            [request appendAudioPCMBuffer:buffer];
        }];
        _tapped = YES;
        [engine prepare];
        if (![engine startAndReturnError:nil]) [self complete:@"Could not start the microphone."];
    } @catch (NSException *exception) {
        [self complete:@"Audio input changed. Try again."];
    }
}
- (void)begin:(NSString *)language {
    _phase = @"permission";
    _heartbeat = nowSeconds();
    __weak JurivaCapture *weak = self;
    _watchdog = [NSTimer scheduledTimerWithTimeInterval:0.5 repeats:YES block:^(NSTimer *timer) {
        JurivaCapture *capture = weak;
        if (!capture || capture != current) { [timer invalidate]; return; }
        NSTimeInterval now = nowSeconds();
        if (now - capture.heartbeat > 4) [capture discard];
        else if ([capture.phase isEqual:@"listening"] && now - capture.started >= 45) [capture finish];
        else if ([capture.phase isEqual:@"finishing"] && now - capture.finishing >= 3)
            [capture complete:@"Final transcription timed out. Review any partial text."];
    }];
    _recognizer = [[SFSpeechRecognizer alloc] initWithLocale:[[NSLocale alloc] initWithLocaleIdentifier:language]];
    if (!_recognizer.supportsOnDeviceRecognition) {
        [self complete:@"On-device recognition is unavailable for this language. Try another language or type instead."];
        return;
    }
    [SFSpeechRecognizer requestAuthorization:^(SFSpeechRecognizerAuthorizationStatus status) {
        dispatch_async(dispatch_get_main_queue(), ^{
            JurivaCapture *capture = weak;
            if (!capture || current != capture || ![capture.phase isEqual:@"permission"]) return;
            if (status != SFSpeechRecognizerAuthorizationStatusAuthorized) {
                [capture complete:@"Speech access denied. Check Privacy & Security in System Settings."];
                return;
            }
            [AVCaptureDevice requestAccessForMediaType:AVMediaTypeAudio completionHandler:^(BOOL granted) {
                dispatch_async(dispatch_get_main_queue(), ^{
                    JurivaCapture *active = weak;
                    if (!active || current != active) return;
                    if (granted) [active listen];
                    else [active complete:@"Microphone access denied. Check Privacy & Security in System Settings."];
                });
            }];
        });
    }];
}
@end

// Invoked from a Rust blocking worker, never the UI thread.
char *juriva_voice(const char *identifier, const char *operation, const char *language) {
    __block char *output = NULL;
    dispatch_sync(dispatch_get_main_queue(), ^{
        NSString *key = [NSString stringWithUTF8String:identifier];
        if (!strcmp(operation,"start") && !current) {
            current = [JurivaCapture new];
            current.identifier = key;
            [current begin:[NSString stringWithUTF8String:language]];
        }
        if (![current.identifier isEqual:key]) return;
        if (!strcmp(operation,"cancel")) {
            [current discard];
            output = strdup("{\"phase\":\"cancelled\"}");
            return;
        }
        current.heartbeat = nowSeconds();
        if (!strcmp(operation,"finish")) [current finish];
        NSDictionary *result = @{@"phase":current.phase, @"text":current.transcript ?: @"", @"message":current.message ?: @""};
        NSData *data = [NSJSONSerialization dataWithJSONObject:result options:0 error:nil];
        output = strdup([[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding].UTF8String);
        if ([current.phase isEqual:@"done"] || [current.phase isEqual:@"error"]) [current discard];
    });
    return output;
}
