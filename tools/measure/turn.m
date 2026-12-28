// turn <simulator id> <1 upright | 3 on its side>: turns an iPhone Simulator that has no window. simctl cannot do it.
// It sends the system the same event as Simulator's own menu does. Built by measure.py with clang.
#import <Foundation/Foundation.h>
#import <mach/mach.h>
#import <objc/message.h>
#import <dlfcn.h>
int main(int c, char **v) { @autoreleasepool {
  dlopen("/Library/Developer/PrivateFrameworks/CoreSimulator.framework/CoreSimulator", RTLD_NOW);
  NSError *e = nil; NSPipe *p = [NSPipe pipe]; NSTask *t = [NSTask new]; t.launchPath = @"/usr/bin/xcode-select"; t.arguments = @[@"-p"]; t.standardOutput = p; [t launch];
  NSString *dev = [[[NSString alloc] initWithData:[p.fileHandleForReading readDataToEndOfFile] encoding:4] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
  id ctx = ((id (*)(id, SEL, id, NSError **))objc_msgSend)(NSClassFromString(@"SimServiceContext"), NSSelectorFromString(@"sharedServiceContextForDeveloperDir:error:"), dev, &e);
  id set = ((id (*)(id, SEL, NSError **))objc_msgSend)(ctx, NSSelectorFromString(@"defaultDeviceSetWithError:"), &e);
  for (id d in [set valueForKey:@"devices"]) if ([[[d valueForKey:@"UDID"] UUIDString] isEqualToString:@(v[1])]) {
    mach_port_t port = ((mach_port_t (*)(id, SEL, NSString *, NSError **))objc_msgSend)(d, NSSelectorFromString(@"lookup:error:"), @"PurpleWorkspacePort", &e);
    if (!port) { fprintf(stderr, "no port: %s\n", e.description.UTF8String); return 1; }
    uint8_t b[112] = {0}; mach_msg_header_t *h = (void *)b;
    h->msgh_bits = MACH_MSGH_BITS(MACH_MSG_TYPE_COPY_SEND, 0); h->msgh_size = 108; h->msgh_remote_port = port; h->msgh_id = 0x7B;
    *(uint32_t *)(b + 0x18) = 50 | (1 << 17); *(uint32_t *)(b + 0x48) = 4; *(uint32_t *)(b + 0x4C) = atoi(v[2]);
    kern_return_t r = mach_msg_send(h); if (r) { fprintf(stderr, "%s\n", mach_error_string(r)); return 1; } return 0;
  }
  fprintf(stderr, "no such simulator\n"); return 1; } }
