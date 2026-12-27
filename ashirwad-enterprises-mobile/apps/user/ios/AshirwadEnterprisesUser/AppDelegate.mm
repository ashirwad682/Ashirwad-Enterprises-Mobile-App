#import "AppDelegate.h"

#import <React/RCTBundleURLProvider.h>
#import <React/RCTLinkingManager.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

@interface RCT_EXTERN_MODULE(AshirwadVoiceModule, RCTEventEmitter)
RCT_EXTERN_METHOD(speak:(NSString *)text language:(NSString *)language)
RCT_EXTERN_METHOD(stopSpeaking)
RCT_EXTERN_METHOD(startListening:(NSString *)language)
RCT_EXTERN_METHOD(stopListening)
@end

@implementation AppDelegate

- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)launchOptions
{
  self.moduleName = @"main";

  // You can add your custom initial props in the dictionary below.
  // They will be passed down to the ViewController used by React Native.
  self.initialProps = @{};

  return [super application:application didFinishLaunchingWithOptions:launchOptions];
}

- (NSURL *)sourceURLForBridge:(RCTBridge *)bridge
{
  return [self bundleURL];
}

- (NSURL *)bundleURL
{
#if DEBUG
  return [[RCTBundleURLProvider sharedSettings] jsBundleURLForBundleRoot:@".expo/.virtual-metro-entry"];
#else
  return [[NSBundle mainBundle] URLForResource:@"main" withExtension:@"jsbundle"];
#endif
}

// Linking API
- (BOOL)application:(UIApplication *)application openURL:(NSURL *)url options:(NSDictionary<UIApplicationOpenURLOptionsKey,id> *)options {
  return [super application:application openURL:url options:options] || [RCTLinkingManager application:application openURL:url options:options];
}

// Universal Links
- (BOOL)application:(UIApplication *)application continueUserActivity:(nonnull NSUserActivity *)userActivity restorationHandler:(nonnull void (^)(NSArray<id<UIUserActivityRestoring>> * _Nullable))restorationHandler {
  BOOL result = [RCTLinkingManager application:application continueUserActivity:userActivity restorationHandler:restorationHandler];
  return [super application:application continueUserActivity:userActivity restorationHandler:restorationHandler] || result;
}

// Explicitly define remote notification delegates to ensure compatibility with some third-party libraries
- (void)application:(UIApplication *)application didRegisterForRemoteNotificationsWithDeviceToken:(NSData *)deviceToken
{
  return [super application:application didRegisterForRemoteNotificationsWithDeviceToken:deviceToken];
}

// Explicitly define remote notification delegates to ensure compatibility with some third-party libraries
- (void)application:(UIApplication *)application didFailToRegisterForRemoteNotificationsWithError:(NSError *)error
{
  return [super application:application didFailToRegisterForRemoteNotificationsWithError:error];
}

// Explicitly define remote notification delegates to ensure compatibility with some third-party libraries
- (void)application:(UIApplication *)application didReceiveRemoteNotification:(NSDictionary *)userInfo fetchCompletionHandler:(void (^)(UIBackgroundFetchResult))completionHandler
{
  return [super application:application didReceiveRemoteNotification:userInfo fetchCompletionHandler:completionHandler];
}

#pragma mark - UISceneSession lifecycle (iOS 27+)

- (UISceneConfiguration *)application:(UIApplication *)application configurationForConnectingSceneSession:(UISceneSession *)connectingSceneSession options:(UISceneConnectionOptions *)options
{
  UISceneConfiguration *sceneConfig = [[UISceneConfiguration alloc] initWithName:@"Default Configuration" sessionRole:connectingSceneSession.role];
  sceneConfig.delegateClass = [SceneDelegate class];
  return sceneConfig;
}

@end

#pragma mark - SceneDelegate Implementation

@implementation SceneDelegate

- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)connectionOptions
{
  if (![scene isKindOfClass:[UIWindowScene class]]) {
    return;
  }
  UIWindowScene *windowScene = (UIWindowScene *)scene;
  AppDelegate *appDelegate = (AppDelegate *)[UIApplication sharedApplication].delegate;
  if (appDelegate.window) {
    self.window = appDelegate.window;
    self.window.windowScene = windowScene;
    [self.window makeKeyAndVisible];
  }
  for (UIOpenURLContext *urlContext in connectionOptions.URLContexts) {
    [[UIApplication sharedApplication].delegate application:[UIApplication sharedApplication] openURL:urlContext.URL options:@{}];
  }
}

- (void)sceneDidDisconnect:(UIScene *)scene {}
- (void)sceneDidBecomeActive:(UIScene *)scene {}
- (void)sceneWillResignActive:(UIScene *)scene {}
- (void)sceneWillEnterForeground:(UIScene *)scene {}
- (void)sceneDidEnterBackground:(UIScene *)scene {}

- (void)scene:(UIScene *)scene openURLContexts:(NSSet<UIOpenURLContext *> *)URLContexts
{
  for (UIOpenURLContext *urlContext in URLContexts) {
    [[UIApplication sharedApplication].delegate application:[UIApplication sharedApplication] openURL:urlContext.URL options:@{}];
  }
}

@end

#pragma mark - Dynamic Festival App Icon Native Module

@interface FestivalIconModule : NSObject <RCTBridgeModule>
@end

@implementation FestivalIconModule

RCT_EXPORT_MODULE(FestivalIconModule);

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

- (dispatch_queue_t)methodQueue
{
  return dispatch_get_main_queue();
}

RCT_EXPORT_METHOD(getCurrentIcon:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  if (@available(iOS 10.3, *)) {
    resolve([UIApplication sharedApplication].alternateIconName ?: @"primary");
  } else {
    resolve(@"primary");
  }
}

RCT_EXPORT_METHOD(setFestivalIcon:(NSString *)iconName
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  if (@available(iOS 10.3, *)) {
    if (![UIApplication sharedApplication].supportsAlternateIcons) {
      resolve(@{ @"changed": @NO, @"reason": @"unsupported" });
      return;
    }

    NSString *targetName = (iconName == nil || iconName.length == 0 || [iconName isEqualToString:@"primary"])
      ? nil
      : iconName;
    NSString *currentName = [UIApplication sharedApplication].alternateIconName;

    if ((targetName == nil && currentName == nil) ||
        (targetName != nil && currentName != nil && [targetName isEqualToString:currentName])) {
      resolve(@{ @"changed": @NO, @"icon": currentName ?: @"primary" });
      return;
    }

    [[UIApplication sharedApplication] setAlternateIconName:targetName completionHandler:^(NSError * _Nullable error) {
      if (error) {
        reject(@"ICON_CHANGE_FAILED", error.localizedDescription ?: @"Unable to switch app icon", error);
      } else {
        resolve(@{ @"changed": @YES, @"icon": targetName ?: @"primary" });
      }
    }];
  } else {
    resolve(@{ @"changed": @NO, @"reason": @"ios_version" });
  }
}

@end
