import ExpoModulesCore
import StoreKit

private let trialID = "com.lecercle127.app.trial3days"
private let fullID = "com.lecercle127.app.lifetime"
private let ids = [trialID, fullID]
private enum AccessError: Error { case invalid, unavailable }

public final class CercleAccessModule: Module {
  private var observer: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("CercleAccess")
    Events("accessChanged")
    OnStartObserving {
      self.observer = Task { [weak self] in
        for await update in StoreKit.Transaction.updates {
          guard !Task.isCancelled else { break }
          guard case .verified(let transaction) = update,
                ids.contains(transaction.productID) else { continue }
          await transaction.finish()
          self?.sendEvent("accessChanged", [:])
        }
      }
    }
    OnStopObserving { self.observer?.cancel() }
    OnDestroy { self.observer?.cancel() }

    AsyncFunction("access") { () async throws -> [String: String] in
      try await Self.access()
    }
    AsyncFunction("restore") { () async throws -> [String: String] in
      try await AppStore.sync()
      return try await Self.access()
    }
    AsyncFunction("prices") { () async throws -> [String: String] in
      let products = try await Product.products(for: ids)
      guard let full = products.first(where: { $0.id == fullID }),
            full.type == .nonConsumable, full.price > 0 else { throw AccessError.unavailable }
      let trial = products.first { $0.id == trialID && $0.type == .nonConsumable && $0.price == 0 }
      return ["price": full.displayPrice, "trial": trial == nil ? "no" : "yes"]
    }
    AsyncFunction("purchase") { (kind: String, displayedPrice: String) async throws -> String in
      guard kind == "trial" || kind == "full" else { throw AccessError.invalid }
      let current = try await Self.access()
      if current["owned"] == "yes" || (kind == "trial" && current["trial"] != nil) {
        return "refresh"
      }
      let id = kind == "trial" ? trialID : fullID
      guard let product = try await Product.products(for: [id]).first,
            product.id == id, product.type == .nonConsumable,
            kind == "trial" ? product.price == 0 : (product.price > 0 && product.displayPrice == displayedPrice)
      else { throw AccessError.unavailable }
      switch try await product.purchase() {
      case .success(.verified(let tx)):
        guard tx.productID == id, tx.revocationDate == nil else { throw AccessError.invalid }
        await tx.finish()
        return "refresh"
      case .userCancelled: return "cancelled"
      case .pending: return "pending"
      default: throw AccessError.invalid
      }
    }
  }

  private static func access() async throws -> [String: String] {
    var result = [String: String]()
    var uncertain = false
    for await item in StoreKit.Transaction.currentEntitlements {
      switch item {
      case .verified(let tx):
        guard tx.revocationDate == nil, tx.productType == .nonConsumable else { continue }
        if tx.productID == fullID { return ["owned": "yes"] }
        if tx.productID == trialID {
          result["trial"] = String(tx.originalPurchaseDate.timeIntervalSince1970 * 1000)
        }
      case .unverified(let tx, _):
        if ids.contains(tx.productID) { uncertain = true }
      }
    }
    // Une mise à jour ou une réinstallation conserve le tout premier numéro de build.
    // Les reçus Sandbox indiquent souvent 1.0, même pour une installation neuve.
    guard case .verified(let app) = try await AppTransaction.shared,
          app.bundleID == "com.lecercle127.app" else { throw AccessError.invalid }
    if app.environment == .production {
      let parts = app.originalAppVersion.split(separator: ".")
      guard let first = parts.first, let build = Int(first), build > 0 else { throw AccessError.invalid }
      if build <= 66 { return ["owned": "yes"] }
    }
    if uncertain { throw AccessError.invalid }
    return result
  }
}
