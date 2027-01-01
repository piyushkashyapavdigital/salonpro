#import <Foundation/Foundation.h>
#import <React/RCTBridgeModule.h>
#import <Security/Security.h>

static NSString *const kSalonSecureStoreService = @"com.salonpro.secure";

/**
 * Keychain-backed storage for the session token.
 *
 * Exposed to JS as `NativeModules.SalonSecureStore`, matching the Android
 * Keystore module. Items are device-only and available after first unlock.
 */
@interface SalonSecureStore : NSObject <RCTBridgeModule>
@end

@implementation SalonSecureStore

RCT_EXPORT_MODULE(SalonSecureStore);

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

RCT_EXPORT_METHOD(getItem:(NSString *)key
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  NSDictionary *query = @{
    (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
    (__bridge id)kSecAttrService: kSalonSecureStoreService,
    (__bridge id)kSecAttrAccount: key,
    (__bridge id)kSecReturnData: @YES,
    (__bridge id)kSecMatchLimit: (__bridge id)kSecMatchLimitOne,
  };
  CFTypeRef result = NULL;
  OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &result);
  if (status == errSecItemNotFound) {
    resolve([NSNull null]);
    return;
  }
  if (status != errSecSuccess) {
    reject(@"secure_store_failed", [NSString stringWithFormat:@"Keychain error %d", (int)status], nil);
    return;
  }
  NSData *data = (__bridge_transfer NSData *)result;
  NSString *value = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
  resolve(value ?: [NSNull null]);
}

RCT_EXPORT_METHOD(setItem:(NSString *)key
                  value:(NSString *)value
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  NSDictionary *query = @{
    (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
    (__bridge id)kSecAttrService: kSalonSecureStoreService,
    (__bridge id)kSecAttrAccount: key,
  };
  NSDictionary *dataUpdate = @{
    (__bridge id)kSecValueData: [value dataUsingEncoding:NSUTF8StringEncoding],
  };
  OSStatus status = SecItemUpdate((__bridge CFDictionaryRef)query, (__bridge CFDictionaryRef)dataUpdate);
  if (status == errSecItemNotFound) {
    NSMutableDictionary *insert = [query mutableCopy];
    [insert addEntriesFromDictionary:dataUpdate];
    [insert setObject:(__bridge id)kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
               forKey:(__bridge id)kSecAttrAccessible];
    status = SecItemAdd((__bridge CFDictionaryRef)insert, NULL);
  }
  if (status == errSecSuccess) {
    resolve(@YES);
    return;
  }
  reject(@"secure_store_failed", [NSString stringWithFormat:@"Keychain error %d", (int)status], nil);
}

RCT_EXPORT_METHOD(deleteItem:(NSString *)key
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  NSDictionary *query = @{
    (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
    (__bridge id)kSecAttrService: kSalonSecureStoreService,
    (__bridge id)kSecAttrAccount: key,
  };
  OSStatus status = SecItemDelete((__bridge CFDictionaryRef)query);
  if (status == errSecSuccess || status == errSecItemNotFound) {
    resolve(@YES);
    return;
  }
  reject(@"secure_store_failed", [NSString stringWithFormat:@"Keychain error %d", (int)status], nil);
}

@end
